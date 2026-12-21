import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { cache } from "react";
import { db, type Executor } from "@/lib/db";
import { accounts, transactions } from "@/lib/db/schema";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

/**
 * Income/expense for on-budget accounts within [from, to). Cents. Transfers
 * between the user's own accounts and unreviewed bank imports are
 * excluded so moving your own money, or an import nobody has looked at yet,
 * never inflates these figures. Manual pending rows count.
 */
export const getSummary = cache(
	async (
		from: string,
		to: string,
		executor: Executor = db,
	): Promise<SummaryResponse> => {
		const row = await executor
			.select({
				income: sql<number>`coalesce(sum(${transactions.deposit}), 0)`,
				expense: sql<number>`coalesce(sum(${transactions.payment}), 0)`,
			})
			.from(transactions)
			.innerJoin(accounts, eq(transactions.account_id, accounts.id))
			.where(
				and(
					gte(transactions.date, from),
					lt(transactions.date, to),
					eq(accounts.account_type, "on_budget"),
					excludeUnreviewedImports,
					isNull(transactions.transfer_id),
				),
			)
			.get();

		return {
			income: Number(row?.income || 0),
			expense: Number(row?.expense || 0),
		};
	},
);
