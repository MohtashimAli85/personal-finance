import {
	and,
	asc,
	count,
	desc,
	eq,
	getTableColumns,
	isNull,
	type SQL,
	sql,
} from "drizzle-orm";
import { cache } from "react";
import { accountBalance } from "@/lib/balance";
import { db, type Executor } from "@/lib/db";
import { accounts, transactions } from "@/lib/db/schema";
import { excludeStartingBalances } from "@/lib/summary";

const selectAccounts = async (executor: Executor, where?: SQL) =>
	await executor
		.select({ ...getTableColumns(accounts), balance: accountBalance })
		.from(accounts)
		.where(where)
		.orderBy(asc(accounts.created_at))
		.all();

export const getAccounts = cache(
	async (executor: Executor = db): Promise<Account[]> =>
		selectAccounts(executor, isNull(accounts.closed_at)),
);

export const getAllAccounts = cache(
	async (executor: Executor = db): Promise<Account[]> =>
		selectAccounts(executor),
);

export const getAccountById = cache(
	async (id: string, executor: Executor = db): Promise<Account | null> =>
		(await selectAccounts(executor, eq(accounts.id, id)))[0] ?? null,
);

export const countAccountTransactions = cache(
	async (accountId: string, executor: Executor = db): Promise<number> => {
		return (
			(
				await executor
					.select({ n: count() })
					.from(transactions)
					.where(eq(transactions.account_id, accountId))
					.get()
			)?.n ?? 0
		);
	},
);

export const getDefaultAccountId = cache(
	async (executor: Executor = db): Promise<string | null> => {
		const lastUsed = await executor
			.select({ id: accounts.id })
			.from(transactions)
			.innerJoin(accounts, eq(accounts.id, transactions.account_id))
			.where(and(isNull(accounts.closed_at), excludeStartingBalances))
			.orderBy(desc(transactions.date), desc(sql`${transactions}.rowid`))
			.limit(1)
			.get();
		return lastUsed?.id ?? (await getAccounts(executor))[0]?.id ?? null;
	},
);
