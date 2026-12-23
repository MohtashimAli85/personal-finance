import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { db, type Executor, withTransaction } from "@/lib/db";
import { accounts, transactions } from "@/lib/db/schema";
import { UserError } from "@/lib/user-error";

type TransactionInsert = typeof transactions.$inferInsert;

export type TransactionPatch = Partial<
	Pick<
		TransactionInsert,
		| "account_id"
		| "category_id"
		| "payment"
		| "deposit"
		| "date"
		| "notes"
		| "status"
	>
>;

/** What a transfer's other leg takes from an edit: the amount, flipped to the
 * other side, and the date. */
function mirrorPatch(patch: TransactionPatch): TransactionPatch {
	const mirrored: TransactionPatch = {};
	if ("payment" in patch) {
		mirrored.payment = patch.deposit;
		mirrored.deposit = patch.payment;
	}
	if (patch.date) mirrored.date = patch.date;
	return mirrored;
}

const isEmpty = (patch: TransactionPatch) => Object.keys(patch).length === 0;

const NOT_CROSSING =
	"Only a transfer between a budget account and a track-only account can have a category.";

/** The one account of a transfer that is in the budget, when the other is not. */
function budgetSide<T extends { type: Account["account_type"] | null }>(
	sides: T[],
): T | undefined {
	const inBudget = sides.filter((side) => side.type === "on_budget");
	return sides.length === 2 && inBudget.length === 1 ? inBudget[0] : undefined;
}

/** Keeps a transfer's category on its budget leg only, and drops it when the
 * transfer no longer crosses the budget. `undefined` keeps the current one. */
async function placeTransferCategory(
	transferId: string,
	categoryId: string | null | undefined,
	executor: Executor,
) {
	const legs = await executor
		.select({
			id: transactions.id,
			category_id: transactions.category_id,
			type: accounts.account_type,
		})
		.from(transactions)
		.leftJoin(accounts, eq(transactions.account_id, accounts.id))
		.where(eq(transactions.transfer_id, transferId))
		.all();
	const budgetLeg = budgetSide(legs);
	if (categoryId && !budgetLeg) throw new UserError(NOT_CROSSING);
	const category =
		categoryId === undefined
			? (legs.find((leg) => leg.category_id)?.category_id ?? null)
			: categoryId;
	await executor
		.update(transactions)
		.set({ category_id: null })
		.where(eq(transactions.transfer_id, transferId))
		.run();
	if (budgetLeg && category) {
		await executor
			.update(transactions)
			.set({ category_id: category })
			.where(eq(transactions.id, budgetLeg.id))
			.run();
	}
}

export async function updateTransactionRecord(
	id: string,
	patch: TransactionPatch,
) {
	await withTransaction(async (tx) => {
		const existing = await tx
			.select({ transfer_id: transactions.transfer_id })
			.from(transactions)
			.where(eq(transactions.id, id))
			.get();
		if (!existing) throw new UserError("Transaction not found.");

		const partner = existing.transfer_id
			? await tx
					.select({ id: transactions.id, account_id: transactions.account_id })
					.from(transactions)
					.where(
						and(
							eq(transactions.transfer_id, existing.transfer_id),
							ne(transactions.id, id),
						),
					)
					.get()
			: undefined;
		if (
			partner &&
			patch.account_id &&
			patch.account_id === partner.account_id
		) {
			throw new UserError("Cannot transfer an account to itself");
		}

		const transferId =
			partner && ("category_id" in patch || "account_id" in patch)
				? existing.transfer_id
				: null;
		const { category_id, ...rest } = patch;
		const own = transferId ? rest : patch;
		if (!isEmpty(own)) {
			await tx
				.update(transactions)
				.set(own)
				.where(eq(transactions.id, id))
				.run();
		}
		const mirrored = mirrorPatch(patch);
		if (partner && !isEmpty(mirrored)) {
			await tx
				.update(transactions)
				.set(mirrored)
				.where(eq(transactions.id, partner.id))
				.run();
		}
		if (transferId) await placeTransferCategory(transferId, category_id, tx);
	});
}

export async function createTransactionRecord(
	values: Omit<TransactionInsert, "id">,
	executor: Executor = db,
): Promise<string> {
	const id = crypto.randomUUID();
	await executor
		.insert(transactions)
		.values({ ...values, id })
		.run();
	return id;
}

/** Deletes the transactions and the other leg of any transfer among them,
 * returning every row removed. */
export async function deleteTransactionRecords(ids: string[]) {
	if (ids.length === 0) return [];
	return withTransaction(async (tx) => {
		const transferIds = (
			await tx
				.select({ transfer_id: transactions.transfer_id })
				.from(transactions)
				.where(
					and(
						inArray(transactions.id, ids),
						isNotNull(transactions.transfer_id),
					),
				)
				.all()
		).flatMap((row) => (row.transfer_id ? [row.transfer_id] : []));
		return await tx
			.delete(transactions)
			.where(
				or(
					inArray(transactions.id, ids),
					transferIds.length
						? inArray(transactions.transfer_id, transferIds)
						: undefined,
				),
			)
			.returning()
			.all();
	});
}

export async function bulkUpdateTransactionStatus(
	ids: string[],
	status: "pending" | "cleared",
) {
	if (ids.length === 0) return;
	await db
		.update(transactions)
		.set({ status })
		.where(inArray(transactions.id, ids))
		.run();
}

export async function bulkUpdateTransactionCategory(
	ids: string[],
	categoryId: string | null,
) {
	if (ids.length === 0) return;
	const takesCategory = or(
		isNull(transactions.transfer_id),
		sql`exists (
			select 1 from accounts as own, transactions as partner, accounts as other
			where own.id = ${transactions.account_id} and own.account_type = 'on_budget'
				and partner.transfer_id = ${transactions.transfer_id}
				and partner.id != ${transactions.id}
				and other.id = partner.account_id and other.account_type = 'off_budget'
		)`,
	);
	await db
		.update(transactions)
		.set({ category_id: categoryId })
		.where(
			and(
				inArray(transactions.id, ids),
				categoryId ? takesCategory : undefined,
			),
		)
		.run();
}

/**
 * Creates a linked pair of transactions moving money between two of the
 * user's own accounts. Transfers are never counted as income or spending. One
 * between a budget and a track-only account changes Left to plan, or the
 * category given, which is stored on the budget leg.
 */
export async function createTransferRecord(
	input: {
		fromAccountId: string;
		toAccountId: string;
		amount: number;
		date: string;
		notes?: string | null;
		categoryId?: string | null;
	},
	executor: Executor = db,
) {
	if (input.fromAccountId === input.toAccountId) {
		throw new UserError("Cannot transfer an account to itself");
	}
	if (input.amount <= 0) {
		throw new UserError("Transfer amount must be greater than zero");
	}
	let categoryAccountId: string | undefined;
	if (input.categoryId) {
		const sides = await executor
			.select({ id: accounts.id, type: accounts.account_type })
			.from(accounts)
			.where(inArray(accounts.id, [input.fromAccountId, input.toAccountId]))
			.all();
		categoryAccountId = budgetSide(sides)?.id;
		if (!categoryAccountId) throw new UserError(NOT_CROSSING);
	}
	const transferId = crypto.randomUUID();
	const leg = (
		accountId: string,
		payment: number | null,
		deposit: number | null,
	): TransactionInsert => ({
		id: crypto.randomUUID(),
		account_id: accountId,
		payment,
		deposit,
		date: input.date,
		notes: input.notes || "Transfer",
		source: "transfer",
		status: "cleared",
		transfer_id: transferId,
		category_id: accountId === categoryAccountId ? input.categoryId : null,
	});
	await executor
		.insert(transactions)
		.values([
			leg(input.fromAccountId, input.amount, null),
			leg(input.toAccountId, null, input.amount),
		])
		.run();
}
