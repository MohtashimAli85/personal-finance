import { and, eq, isNull, sql } from "drizzle-orm";
import { toDateKey } from "@/lib/date";
import { db, type Executor, withTransaction } from "@/lib/db";
import { accounts, app_settings, transactions } from "@/lib/db/schema";
import { createTransactionRecord } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";

export const BALANCE_VERIFIED_KEY = "balance_verified_at";

export async function getPendingTotal(
	executor: Executor = db,
): Promise<number> {
	const row = await executor
		.select({
			total: sql<number>`coalesce(sum(coalesce(${transactions.deposit},0) - coalesce(${transactions.payment},0)), 0)`,
		})
		.from(transactions)
		.innerJoin(accounts, eq(accounts.id, transactions.account_id))
		.where(and(eq(transactions.status, "pending"), isNull(accounts.closed_at)))
		.get();
	return Number(row?.total ?? 0);
}

export async function getBalanceVerifiedAt(
	executor: Executor = db,
): Promise<string | null> {
	const row = await executor
		.select({ value: app_settings.value })
		.from(app_settings)
		.where(eq(app_settings.key, BALANCE_VERIFIED_KEY))
		.get();
	return row?.value ?? null;
}

/** Records the user's check against the bank: each adjustment (signed cents)
 * becomes a transaction, then the check is timestamped. */
export async function saveBalanceCheckRecord(
	accountId: string | null,
	adjustments: { categoryId: string | null; amount: number }[],
) {
	const nonZero = adjustments.filter((adjustment) => adjustment.amount !== 0);
	if (nonZero.length > 0 && !accountId) {
		throw new UserError("Pick an account for the adjustments.");
	}
	const date = toDateKey(new Date());
	await withTransaction(async (tx) => {
		for (const { categoryId, amount } of nonZero) {
			await createTransactionRecord(
				{
					account_id: accountId,
					category_id: categoryId,
					payment: amount < 0 ? -amount : null,
					deposit: amount > 0 ? amount : null,
					date,
					notes: "Balance adjustment",
					source: "manual",
					status: "cleared",
				},
				tx,
			);
		}
		const value = new Date().toISOString();
		await tx
			.insert(app_settings)
			.values({ key: BALANCE_VERIFIED_KEY, value })
			.onConflictDoUpdate({
				target: app_settings.key,
				set: { value, updated_at: sql`(datetime('now'))` },
			})
			.run();
	});
}
