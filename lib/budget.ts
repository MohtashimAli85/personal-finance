import { and, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { cache } from "react";
import { getGroupedCategories } from "@/lib/category";
import {
	getMonthRange,
	isMonthKey,
	monthsBetween,
	prevMonthKey,
} from "@/lib/date";
import { db, type Executor, withTransaction } from "@/lib/db";
import {
	accounts,
	budget_months,
	goals,
	monthly_budgets,
	transactions,
} from "@/lib/db/schema";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

interface BudgetCell {
	amount: number;
	carryover: boolean;
}

interface Ledger {
	firstMonth: string | null;
	spent: Map<string, number>;
	moved: Map<string, number>;
	transfers: Map<string, number>;
	budgets: Map<string, BudgetCell>;
	buffered: Map<string, number>;
}

const cellKey = (month: string, categoryId: string) => `${month}|${categoryId}`;

const monthOfTransaction = sql<string>`substr(${transactions.date}, 1, 7)`;
const netAmount = sql<number>`coalesce(sum(coalesce(${transactions.deposit},0) - coalesce(${transactions.payment},0)), 0)`;

/** True for an uncategorised transfer leg unless the other leg is one too and
 * also in the budget: only that pair moves no money in or out of the budget. */
const crossesBudgetEdge = sql`not exists (
	select 1 from transactions as partner
	inner join accounts as partner_account on partner_account.id = partner.account_id
	where partner.transfer_id = ${transactions.transfer_id}
		and partner.id != ${transactions.id}
		and partner.category_id is null
		and partner_account.account_type = 'on_budget'
		and not (partner.status = 'pending' and partner.source = 'email')
)`;

async function loadLedger(executor: Executor): Promise<Ledger> {
	const spentQuery = executor
		.select({
			month: monthOfTransaction,
			categoryId: transactions.category_id,
			amount: netAmount,
			moved: sql<number>`coalesce(sum(case when ${transactions.transfer_id} is not null then coalesce(${transactions.deposit},0) - coalesce(${transactions.payment},0) end), 0)`,
		})
		.from(transactions)
		.innerJoin(accounts, eq(transactions.account_id, accounts.id))
		.where(
			and(
				isNotNull(transactions.category_id),
				eq(accounts.account_type, "on_budget"),
				excludeUnreviewedImports,
			),
		)
		.groupBy(monthOfTransaction, transactions.category_id)
		.all();
	const transferQuery = executor
		.select({ month: monthOfTransaction, amount: netAmount })
		.from(transactions)
		.innerJoin(accounts, eq(transactions.account_id, accounts.id))
		.where(
			and(
				isNotNull(transactions.transfer_id),
				isNull(transactions.category_id),
				eq(accounts.account_type, "on_budget"),
				excludeUnreviewedImports,
				crossesBudgetEdge,
			),
		)
		.groupBy(monthOfTransaction)
		.all();
	const budgetQuery = executor
		.select({
			month: monthly_budgets.month,
			category_id: monthly_budgets.category_id,
			amount: monthly_budgets.amount,
			carryover: monthly_budgets.carryover,
		})
		.from(monthly_budgets)
		.all();
	const bufferedQuery = executor
		.select({ month: budget_months.month, buffered: budget_months.buffered })
		.from(budget_months)
		.all();
	const [spentRows, transferRows, budgetRows, bufferedRows] = await Promise.all(
		[spentQuery, transferQuery, budgetQuery, bufferedQuery],
	);

	const months = [
		...spentRows.map((row) => row.month),
		...budgetRows.map((row) => row.month),
		...transferRows.map((row) => row.month),
	].sort();

	return {
		firstMonth: months[0] ?? null,
		spent: new Map(
			spentRows.map((row) => [
				cellKey(row.month, row.categoryId ?? ""),
				Number(row.amount) || 0,
			]),
		),
		moved: new Map(
			spentRows.map((row) => [
				cellKey(row.month, row.categoryId ?? ""),
				Number(row.moved) || 0,
			]),
		),
		transfers: new Map(
			transferRows.map((row) => [row.month, Number(row.amount) || 0]),
		),
		budgets: new Map(
			budgetRows.map((row) => [
				cellKey(row.month, row.category_id),
				{ amount: row.amount, carryover: row.carryover },
			]),
		),
		buffered: new Map(bufferedRows.map((row) => [row.month, row.buffered])),
	};
}

export async function usedCategoryIds(
	executor: Executor = db,
): Promise<Set<string>> {
	const rows = await executor
		.select({ id: transactions.category_id })
		.from(transactions)
		.where(isNotNull(transactions.category_id))
		.union(
			executor
				.select({ id: monthly_budgets.category_id })
				.from(monthly_budgets)
				.where(ne(monthly_budgets.amount, 0)),
		)
		.union(executor.select({ id: goals.category_id }).from(goals))
		.all();
	return new Set(rows.map((row) => row.id ?? ""));
}

export async function getCategoryGoalName(
	categoryId: string,
	executor: Executor = db,
): Promise<string | null> {
	return (
		(
			await executor
				.select({ name: goals.name })
				.from(goals)
				.where(eq(goals.category_id, categoryId))
				.get()
		)?.name ?? null
	);
}

export async function isCategoryInUse(
	categoryId: string,
	executor: Executor = db,
): Promise<boolean> {
	const [row] = await executor.all<unknown[] | { used: number }>(
		sql`select exists(select 1 from ${transactions} where ${transactions.category_id} = ${categoryId}) or exists(select 1 from ${monthly_budgets} where ${monthly_budgets.category_id} = ${categoryId} and ${monthly_budgets.amount} != 0) as used`,
	);
	const used = Array.isArray(row) ? row[0] : row?.used;
	return Boolean(used);
}

async function uncategorizedSpending(
	month: string,
	executor: Executor,
): Promise<number> {
	const { start, end } = getMonthRange(month);
	return (
		(
			await executor
				.select({
					total: sql<number>`coalesce(sum(coalesce(${transactions.payment},0) - coalesce(${transactions.deposit},0)), 0)`,
				})
				.from(transactions)
				.innerJoin(accounts, eq(transactions.account_id, accounts.id))
				.where(
					and(
						isNull(transactions.category_id),
						isNull(transactions.transfer_id),
						eq(accounts.account_type, "on_budget"),
						excludeUnreviewedImports,
						sql`${transactions.date} >= ${start}`,
						sql`${transactions.date} < ${end}`,
					),
				)
				.get()
		)?.total ?? 0
	);
}

/**
 * Actual Budget's envelope math (loot-core/src/server/budget/envelope.ts),
 * walked month by month from the first month with data:
 * - category balance = budgeted + spent + previous balance, where a negative
 *   previous balance only carries when that category had rollover enabled;
 * - otherwise overspending resets to 0 and is taken from the next month's
 *   To Budget ("overspent last month");
 * - To Budget = income + last month's To Budget and hold + last month's
 *   overspending + uncategorised transfers with accounts outside the budget
 *   - budgeted - held for next month.
 */
export async function computeBudgetView(
	month: string,
	executor: Executor = db,
): Promise<BudgetView> {
	if (!isMonthKey(month)) {
		throw new Error(`Invalid month key: ${month}`);
	}

	const [allGroups, ledger, used, uncategorizedActivity] = await Promise.all([
		getGroupedCategories(executor),
		loadLedger(executor),
		usedCategoryIds(executor),
		uncategorizedSpending(month, executor),
	]);
	const expenseGroups = allGroups.filter((g) => !g.is_income);
	const expenseCategories = expenseGroups.flatMap((g) => g.categories);
	const incomeGroup = allGroups.find((g) => g.is_income) ?? null;
	const incomeCategories = incomeGroup?.categories ?? [];

	const spentIn = (m: string, id: string) =>
		ledger.spent.get(cellKey(m, id)) ?? 0;
	const budgetIn = (m: string, id: string) =>
		ledger.budgets.get(cellKey(m, id));

	const firstMonth =
		ledger.firstMonth && ledger.firstMonth < month ? ledger.firstMonth : month;

	let prevBalance = new Map<string, number>();
	let prevCarryover = new Map<string, boolean>();
	let prevToBudget = 0;
	let prevBuffered = 0;
	let view: BudgetView | null = null;

	for (const m of monthsBetween(firstMonth, month)) {
		const income = incomeCategories.reduce(
			(sum, c) => sum + spentIn(m, c.id),
			0,
		);
		const lastMonthOverspent = expenseCategories.reduce((sum, c) => {
			const previous = prevBalance.get(c.id) ?? 0;
			return prevCarryover.get(c.id) ? sum : sum + Math.min(previous, 0);
		}, 0);

		const balance = new Map<string, number>();
		const carryover = new Map<string, boolean>();
		let budgeted = 0;
		for (const c of expenseCategories) {
			const cell = budgetIn(m, c.id);
			const previous = prevBalance.get(c.id) ?? 0;
			const carried = prevCarryover.get(c.id)
				? previous
				: Math.max(previous, 0);
			budgeted += cell?.amount ?? 0;
			balance.set(c.id, (cell?.amount ?? 0) + spentIn(m, c.id) + carried);
			carryover.set(c.id, cell?.carryover ?? prevCarryover.get(c.id) ?? false);
		}

		const buffered = ledger.buffered.get(m) ?? 0;
		const fromLastMonth = prevToBudget + prevBuffered;
		const availableFunds = income + fromLastMonth;
		const trackOnlyTransfers = ledger.transfers.get(m) ?? 0;
		const toBudget =
			availableFunds +
			lastMonthOverspent +
			trackOnlyTransfers -
			budgeted -
			buffered;

		if (m === month) {
			const groups: BudgetGroup[] = expenseGroups.map((group) => ({
				id: group.id,
				name: group.name,
				sort_order: group.sort_order ?? 9998,
				is_income: false,
				hidden: group.hidden ?? false,
				can_delete: group.categories.length === 0,
				categories: group.categories.map((c) => ({
					id: c.id,
					name: c.name,
					group_id: c.group_id,
					hidden: c.hidden ?? false,
					budgeted: budgetIn(m, c.id)?.amount ?? 0,
					spent: spentIn(m, c.id),
					moved: ledger.moved.get(cellKey(m, c.id)) ?? 0,
					balance: balance.get(c.id) ?? 0,
					carryover: carryover.get(c.id) ?? false,
					in_use: used.has(c.id),
					recurring: c.recurring_amount ?? 0,
				})),
			}));
			view = {
				month,
				income,
				fromLastMonth,
				availableFunds,
				lastMonthOverspent,
				trackOnlyTransfers,
				budgeted,
				buffered,
				toBudget,
				spent: expenseCategories.reduce((sum, c) => sum + spentIn(m, c.id), 0),
				balance: [...balance.values()].reduce((sum, v) => sum + v, 0),
				uncategorizedActivity,
				groups,
				incomeGroup: incomeGroup
					? {
							id: incomeGroup.id,
							name: incomeGroup.name,
							categories: incomeCategories.map((c) => ({
								id: c.id,
								name: c.name,
								hidden: c.hidden ?? false,
								received: spentIn(m, c.id),
							})),
						}
					: null,
			};
		}

		prevBalance = balance;
		prevCarryover = carryover;
		prevToBudget = toBudget;
		prevBuffered = buffered;
	}

	if (!view) throw new Error(`No budget computed for ${month}`);
	return view;
}

export const getBudgetView = cache(computeBudgetView);

export async function monthHasBudget(
	month: string,
	executor: Executor = db,
): Promise<boolean> {
	const row = await executor
		.select({ id: monthly_budgets.category_id })
		.from(monthly_budgets)
		.where(and(eq(monthly_budgets.month, month), gt(monthly_budgets.amount, 0)))
		.get();
	return row !== undefined;
}

/** Copies each category's budgeted amount from `fromMonth` into `toMonth`,
 * only where `toMonth` has nothing assigned yet. Existing amounts are kept. */
export async function copyBudgetFromMonth(
	fromMonth: string,
	toMonth: string,
): Promise<number> {
	if (!isMonthKey(fromMonth) || !isMonthKey(toMonth)) {
		throw new Error("Invalid month key");
	}
	return withTransaction(async (tx) => {
		const source = await tx
			.select({
				category_id: monthly_budgets.category_id,
				amount: monthly_budgets.amount,
				carryover: monthly_budgets.carryover,
			})
			.from(monthly_budgets)
			.where(
				and(
					eq(monthly_budgets.month, fromMonth),
					gt(monthly_budgets.amount, 0),
				),
			)
			.all();
		const target = new Map(
			(
				await tx
					.select({
						category_id: monthly_budgets.category_id,
						amount: monthly_budgets.amount,
					})
					.from(monthly_budgets)
					.where(eq(monthly_budgets.month, toMonth))
					.all()
			).map((row) => [row.category_id, row.amount]),
		);

		let copied = 0;
		for (const row of source) {
			if ((target.get(row.category_id) ?? 0) !== 0) continue;
			await tx
				.insert(monthly_budgets)
				.values({
					category_id: row.category_id,
					month: toMonth,
					amount: row.amount,
					carryover: row.carryover,
				})
				.onConflictDoUpdate({
					target: [monthly_budgets.category_id, monthly_budgets.month],
					set: { amount: row.amount },
				})
				.run();
			copied += 1;
		}
		return copied;
	});
}

export async function getCategoryBudgetSuggestions(
	categoryId: string,
	month: string,
): Promise<{ lastMonth: number; avg3Months: number }> {
	if (!isMonthKey(month)) throw new Error(`Invalid month key: ${month}`);
	const months = [1, 2, 3].map((n) => {
		let m = month;
		for (let i = 0; i < n; i++) m = prevMonthKey(m);
		return m;
	});
	const rows = await db
		.select({
			month: monthly_budgets.month,
			amount: monthly_budgets.amount,
		})
		.from(monthly_budgets)
		.where(
			and(
				eq(monthly_budgets.category_id, categoryId),
				sql`${monthly_budgets.month} in ${months}`,
			),
		)
		.all();
	const byMonth = new Map(rows.map((r) => [r.month, r.amount]));
	const lastMonth = byMonth.get(months[0]) ?? 0;
	const avg3Months = Math.round(
		months.reduce((sum, m) => sum + (byMonth.get(m) ?? 0), 0) / 3,
	);
	return { lastMonth, avg3Months };
}
