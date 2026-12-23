import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	isNull,
	like,
	lt,
	ne,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { cache } from "react";
import { db, type Executor } from "@/lib/db";
import { accounts, categories, transactions } from "@/lib/db/schema";
import { toCents } from "@/lib/money";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

const partnerTransaction = alias(transactions, "partner_transaction");
const partnerAccount = alias(accounts, "partner_account");

const transactionSelect = {
	id: transactions.id,
	payment: transactions.payment,
	deposit: transactions.deposit,
	date: transactions.date,
	notes: transactions.notes,
	account_id: transactions.account_id,
	category_id: transactions.category_id,
	source: transactions.source,
	status: transactions.status,
	transfer_id: transactions.transfer_id,
	updated_at: transactions.updated_at,
	deleted_at: transactions.deleted_at,
	account_name: accounts.name,
	category_name: categories.name,
	counterpart_account_name: partnerAccount.name,
	account_type: accounts.account_type,
	counterpart_account_type: partnerAccount.account_type,
	counterpart_category_id: partnerTransaction.category_id,
};

const transactionQuery = (executor: Executor) =>
	executor
		.select(transactionSelect)
		.from(transactions)
		.leftJoin(accounts, eq(transactions.account_id, accounts.id))
		.leftJoin(categories, eq(transactions.category_id, categories.id))
		.leftJoin(
			partnerTransaction,
			and(
				eq(partnerTransaction.transfer_id, transactions.transfer_id),
				ne(partnerTransaction.id, transactions.id),
			),
		)
		.leftJoin(
			partnerAccount,
			eq(partnerTransaction.account_id, partnerAccount.id),
		);

function transactionFilter({
	accountId,
	categoryId,
	from,
	to,
	search,
	status,
	amountMin,
	amountMax,
}: SearchParams) {
	const conditions: SQL[] = [];

	if (accountId) {
		conditions.push(eq(transactions.account_id, accountId));
	}

	if (categoryId) {
		conditions.push(eq(transactions.category_id, categoryId));
	}

	if (from) {
		conditions.push(gte(transactions.date, from));
	}

	if (to) {
		conditions.push(lt(transactions.date, to));
	}

	if (search) {
		const pattern = `%${search}%`;
		const searchCondition = or(
			like(transactions.notes, pattern),
			like(accounts.name, pattern),
			like(categories.name, pattern),
		);
		if (searchCondition) conditions.push(searchCondition);
	}

	if (status === "pending" || status === "cleared") {
		conditions.push(eq(transactions.status, status));
	}

	if (amountMin) {
		conditions.push(
			sql`coalesce(${transactions.payment}, ${transactions.deposit}, 0) >= ${toCents(amountMin)}`,
		);
	}
	if (amountMax) {
		conditions.push(
			sql`coalesce(${transactions.payment}, ${transactions.deposit}, 0) <= ${toCents(amountMax)}`,
		);
	}

	return conditions.length > 0 ? and(...conditions) : undefined;
}

const SORTABLE_AMOUNTS = {
	payment: transactions.payment,
	deposit: transactions.deposit,
};

function transactionOrder({ sort, dir }: SearchParams) {
	const direction = dir === "asc" ? asc : desc;
	if (sort === "date") return [direction(transactions.date)];
	if (sort !== "payment" && sort !== "deposit") {
		return [desc(transactions.date)];
	}
	const column = SORTABLE_AMOUNTS[sort];
	return [sql`${column} is null`, direction(column), desc(transactions.date)];
}

export interface TransactionTotals {
	count: number;
	pending: number;
	payment: number;
	deposit: number;
}

/** Totals for everything the filters match, not just the loaded page.
 * payment/deposit are integer cents. Transfers are left out unless one account
 * or category is selected, since otherwise both legs would count twice. */
export const getTransactionTotals = cache(
	async (
		searchParams: SearchParams,
		executor: Executor = db,
	): Promise<TransactionTotals> => {
		const row = await executor
			.select({
				count: count(),
				pending: sql<number>`coalesce(sum(${transactions.status} = 'pending'), 0)`,
				payment: sql<number>`coalesce(sum(case when ${excludeUnreviewedImports} then ${transactions.payment} end), 0)`,
				deposit: sql<number>`coalesce(sum(case when ${excludeUnreviewedImports} then ${transactions.deposit} end), 0)`,
			})
			.from(transactions)
			.leftJoin(accounts, eq(transactions.account_id, accounts.id))
			.leftJoin(categories, eq(transactions.category_id, categories.id))
			.where(
				and(
					transactionFilter(searchParams),
					searchParams.accountId || searchParams.categoryId
						? undefined
						: isNull(transactions.transfer_id),
				),
			)
			.get();
		return {
			count: Number(row?.count ?? 0),
			pending: Number(row?.pending ?? 0),
			payment: Number(row?.payment ?? 0),
			deposit: Number(row?.deposit ?? 0),
		};
	},
);

export const getTransactions = cache(
	async (
		searchParams: SearchParams,
		executor: Executor = db,
	): Promise<Paginated<TransactionRow>> => {
		try {
			const limit = Number(searchParams.limit || "50");
			const offset = Number(searchParams.offset || "0");
			const whereClause = transactionFilter(searchParams);
			const order = transactionOrder(searchParams);

			// limit=0 means fetch all (used by export)
			if (limit === 0) {
				const rows = await transactionQuery(executor)
					.where(whereClause)
					.orderBy(...order)
					.all();
				return { data: rows, hasMore: false };
			}

			const rows = await transactionQuery(executor)
				.where(whereClause)
				.orderBy(...order)
				.limit(limit + 1)
				.offset(offset || 0)
				.all();
			const hasMore = rows.length > limit;

			return {
				data: hasMore ? rows.slice(0, limit) : rows,
				hasMore,
			};
		} catch (error) {
			console.error("Error fetching transactions:", error);
			return { data: [], hasMore: false };
		}
	},
);
