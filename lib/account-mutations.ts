import { and, eq, ne } from "drizzle-orm";
import { accountBalance } from "@/lib/balance";
import { toDateKey } from "@/lib/date";
import { db, type Executor, withTransaction } from "@/lib/db";
import { accounts, categories } from "@/lib/db/schema";
import { ensureIncomeGroupId } from "@/lib/income-categories";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";
import {
	createTransactionRecord,
	createTransferRecord,
} from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";

async function assertNameFree(
	name: string,
	exceptId?: string,
	executor: Executor = db,
) {
	const clash = await executor
		.select({ id: accounts.id })
		.from(accounts)
		.where(
			and(
				eq(accounts.name, name),
				exceptId ? ne(accounts.id, exceptId) : undefined,
			),
		)
		.get();
	if (clash) {
		throw new UserError("An account with this name already exists.", "name");
	}
}

/** Finds (or creates) the "Starting Balances" category used to attribute a
 * new account's opening balance, so it appears in history and budget
 * activity like any other transaction instead of being an unexplained number. */
async function ensureStartingBalanceCategory(
	executor: Executor = db,
): Promise<string> {
	const existing = await executor
		.select({ id: categories.id })
		.from(categories)
		.where(eq(categories.name, STARTING_BALANCE_CATEGORY))
		.get();
	if (existing) return existing.id;

	const id = crypto.randomUUID();
	await executor
		.insert(categories)
		.values({
			id,
			name: STARTING_BALANCE_CATEGORY,
			group_id: await ensureIncomeGroupId(executor),
		})
		.run();
	return id;
}

export async function createAccountRecord(input: {
	name: string;
	startingBalance: number;
	offBudget: boolean;
}): Promise<string> {
	await assertNameFree(input.name);
	const id = crypto.randomUUID();
	await withTransaction(async (tx) => {
		await tx
			.insert(accounts)
			.values({
				id,
				name: input.name,
				account_type: input.offBudget ? "off_budget" : "on_budget",
			})
			.run();
		const cents = input.startingBalance;
		if (cents === 0) return;
		await createTransactionRecord(
			{
				account_id: id,
				category_id: await ensureStartingBalanceCategory(tx),
				payment: cents < 0 ? -cents : null,
				deposit: cents > 0 ? cents : null,
				date: toDateKey(new Date()),
				notes: "Starting balance",
				source: "manual",
				status: "cleared",
			},
			tx,
		);
	});
	return id;
}

export async function renameAccountRecord(id: string, name: string) {
	await assertNameFree(name, id);
	await db.update(accounts).set({ name }).where(eq(accounts.id, id)).run();
}

export async function setAccountTypeRecord(
	id: string,
	accountType: Account["account_type"],
) {
	const updated = await db
		.update(accounts)
		.set({ account_type: accountType })
		.where(eq(accounts.id, id))
		.returning({ id: accounts.id })
		.all();
	if (updated.length === 0) throw new UserError("Account not found.");
}

/**
 * Archives an account rather than deleting it - its transactions and budget
 * history stay intact and it disappears from pickers, but nothing is lost.
 * If a transferAccountId is given, the account's current balance is moved
 * there first (as a transfer, not a raw balance edit) so the number is
 * accounted for rather than vanishing.
 */
export async function archiveAccountRecord(
	id: string,
	transferAccountId: string | null,
) {
	await withTransaction(async (tx) => {
		const account = await tx
			.select({ balance: accountBalance })
			.from(accounts)
			.where(eq(accounts.id, id))
			.get();
		if (!account) throw new UserError("Account not found.");
		const cents = account.balance;
		if (transferAccountId && transferAccountId !== id && cents !== 0) {
			await createTransferRecord(
				{
					fromAccountId: cents > 0 ? id : transferAccountId,
					toAccountId: cents > 0 ? transferAccountId : id,
					amount: Math.abs(cents),
					date: toDateKey(new Date()),
					notes: "Transfer before closing account",
				},
				tx,
			);
		}
		await tx
			.update(accounts)
			.set({ closed_at: new Date().toISOString() })
			.where(eq(accounts.id, id))
			.run();
	});
}

/**
 * Permanently deletes an account and every transaction it owns (cascade).
 * Irreversible - callers must confirm with the user first, including how
 * many transactions will be destroyed (see lib/account.ts countAccountTransactions).
 */
export async function deleteAccountRecord(id: string) {
	await db.delete(accounts).where(eq(accounts.id, id)).run();
}
