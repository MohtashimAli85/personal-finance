import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { cache } from "react";
import { db, type Executor } from "@/lib/db";
import { accounts, categories, transactions } from "@/lib/db/schema";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

export const excludeStartingBalances = sql`(${transactions.category_id} is null or ${transactions.category_id} not in (select ${categories.id} from ${categories} where ${categories.name} = ${STARTING_BALANCE_CATEGORY}))`;

/** Rows that count as income or spending. Needs the accounts join. */
export const countsAsIncomeOrSpending = and(
	eq(accounts.account_type, "on_budget"),
	excludeUnreviewedImports,
	excludeStartingBalances,
	isNull(transactions.transfer_id),
);

/**
 * Income/expense for on-budget accounts within [from, to). Cents. Transfers
 * between the user's own accounts, unreviewed bank imports and starting
 * balances (opening amounts, not income or spending) are excluded, so moving
 * your own money, an import nobody has looked at yet or an opening balance
 * never inflates these figures. Uncategorised rows and manual pending rows
 * count.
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
					countsAsIncomeOrSpending,
				),
			)
			.get();

		return {
			income: Number(row?.income || 0),
			expense: Number(row?.expense || 0),
		};
	},
);
