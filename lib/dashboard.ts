import { addDays, subDays } from "date-fns";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import {
	type DashboardHistory,
	type MonthHistory,
	rankSpending,
} from "@/lib/chart-period";
import { getMonthKey, getMonthRange, toDateKey } from "@/lib/date";
import { db, type Executor } from "@/lib/db";
import {
	accounts,
	categories,
	category_group,
	transactions,
} from "@/lib/db/schema";
import { countsAsIncomeOrSpending, getSummary } from "@/lib/summary";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

export async function getDailySpend(now = new Date(), executor: Executor = db) {
	const today = toDateKey(now);
	const tomorrow = toDateKey(addDays(now, 1));
	const yesterday = toDateKey(subDays(now, 1));
	const { start } = getMonthRange(getMonthKey(now));
	const [monthToDate, todaySummary, yesterdaySummary] = await Promise.all([
		getSummary(start, tomorrow, executor),
		getSummary(today, tomorrow, executor),
		getSummary(yesterday, today, executor),
	]);

	return {
		today: todaySummary.expense,
		yesterday: yesterdaySummary.expense,
		average: Math.round(monthToDate.expense / now.getDate() / 100) * 100,
	};
}

export async function getMonthlyHistory(
	now = new Date(),
	executor: Executor = db,
): Promise<DashboardHistory> {
	const currentMonth = getMonthKey(now);
	const throughNow = lt(transactions.date, getMonthRange(currentMonth).end);
	const monthOf = sql<string>`substr(${transactions.date}, 1, 7)`;

	const flowsQuery = executor
		.select({
			month: monthOf,
			income: sql<number>`coalesce(sum(${transactions.deposit}), 0)`,
			spent: sql<number>`coalesce(sum(${transactions.payment}), 0)`,
		})
		.from(transactions)
		.innerJoin(accounts, eq(transactions.account_id, accounts.id))
		.where(and(throughNow, countsAsIncomeOrSpending))
		.groupBy(monthOf)
		.all();

	const changesQuery = executor
		.select({
			month: monthOf,
			change: sql<number>`coalesce(sum(coalesce(${transactions.deposit}, 0) - coalesce(${transactions.payment}, 0)), 0)`,
		})
		.from(transactions)
		.where(and(throughNow, excludeUnreviewedImports))
		.groupBy(monthOf)
		.all();

	const groupsQuery = executor
		.select({
			month: monthOf,
			id: category_group.id,
			name: category_group.name,
			spent: sql<number>`coalesce(sum(coalesce(${transactions.payment}, 0) - coalesce(${transactions.deposit}, 0)), 0)`,
		})
		.from(transactions)
		.innerJoin(accounts, eq(transactions.account_id, accounts.id))
		.innerJoin(categories, eq(transactions.category_id, categories.id))
		.innerJoin(
			category_group,
			and(
				eq(categories.group_id, category_group.id),
				eq(category_group.is_income, false),
			),
		)
		.where(
			and(
				throughNow,
				eq(accounts.account_type, "on_budget"),
				excludeUnreviewedImports,
				isNull(transactions.transfer_id),
			),
		)
		.groupBy(monthOf, category_group.id)
		.all();
	const [flows, changes, groups] = await Promise.all([
		flowsQuery,
		changesQuery,
		groupsQuery,
	]);

	const byMonth = new Map<string, MonthHistory>();
	const entry = (month: string) => {
		const existing = byMonth.get(month);
		if (existing) return existing;
		const created: MonthHistory = {
			month,
			income: 0,
			spent: 0,
			netChange: 0,
			groups: [],
		};
		byMonth.set(month, created);
		return created;
	};
	for (const row of flows) {
		const month = entry(row.month);
		month.income = Number(row.income) || 0;
		month.spent = Number(row.spent) || 0;
	}
	for (const row of changes) {
		entry(row.month).netChange = Number(row.change) || 0;
	}
	for (const row of groups) {
		entry(row.month).groups.push({
			id: row.id,
			name: row.name,
			spent: Number(row.spent) || 0,
		});
	}

	return {
		currentMonth,
		months: [...byMonth.values()].sort((a, b) =>
			a.month.localeCompare(b.month),
		),
	};
}

export function getSpendingByGroup(view: BudgetView) {
	return rankSpending(
		view.groups.map((group) => ({
			name: group.name,
			spent: -group.categories.reduce((sum, c) => sum + c.spent, 0),
		})),
	);
}

const budgetCategories = (view: BudgetView) =>
	view.groups.flatMap((group) => group.categories);

export function getHouseSpend(view: BudgetView, excluded: string[]) {
	const skip = new Set(excluded);
	return -budgetCategories(view)
		.filter((category) => !skip.has(category.id))
		.reduce((sum, category) => sum + category.spent - category.moved, 0);
}

export function getOverspent(view: BudgetView) {
	const over = budgetCategories(view)
		.filter((category) => category.balance < 0)
		.sort((a, b) => a.balance - b.balance);
	return {
		total: -over.reduce((sum, category) => sum + category.balance, 0),
		count: over.length,
		worst: over[0] ?? null,
		planned:
			view.budgeted !== 0 ||
			view.lastMonthOverspent !== 0 ||
			over.some((category) => category.carryover),
	};
}
