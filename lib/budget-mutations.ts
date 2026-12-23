import { and, desc, eq, lt, sql } from "drizzle-orm";
import { computeBudgetView, getBudgetView } from "@/lib/budget";
import { TO_BUDGET } from "@/lib/budget-targets";
import { getMonthKey, monthsBetween } from "@/lib/date";
import { db, type Executor, withTransaction } from "@/lib/db";
import { budget_months, categories, monthly_budgets } from "@/lib/db/schema";
import { UserError } from "@/lib/user-error";

export const inheritedCarryover = async (
	categoryId: string,
	month: string,
	executor: Executor = db,
) =>
	(
		await executor
			.select({ carryover: monthly_budgets.carryover })
			.from(monthly_budgets)
			.where(
				and(
					eq(monthly_budgets.category_id, categoryId),
					lt(monthly_budgets.month, month),
				),
			)
			.orderBy(desc(monthly_budgets.month))
			.get()
	)?.carryover ?? false;

/** Adds `delta` cents to a category's budget for one month. */
export async function addToBudget(
	categoryId: string,
	month: string,
	delta: number,
	executor: Executor = db,
) {
	await executor
		.insert(monthly_budgets)
		.values({
			category_id: categoryId,
			month,
			amount: delta,
			carryover: await inheritedCarryover(categoryId, month, executor),
		})
		.onConflictDoUpdate({
			target: [monthly_budgets.category_id, monthly_budgets.month],
			set: { amount: sql`${monthly_budgets.amount} + ${delta}` },
		})
		.run();
}

/** `amount` is the cents assigned this month, not cumulative. */
export async function setBudgetedAmount(
	categoryId: string,
	month: string,
	amount: number,
) {
	const category = await db
		.select({ id: categories.id })
		.from(categories)
		.where(eq(categories.id, categoryId))
		.get();
	if (!category) throw new UserError("Category not found.");

	const cell = and(
		eq(monthly_budgets.category_id, categoryId),
		eq(monthly_budgets.month, month),
	);
	await withTransaction(async (tx) => {
		const existing = await tx
			.select({ carryover: monthly_budgets.carryover })
			.from(monthly_budgets)
			.where(cell)
			.get();
		if (amount === 0 && !existing?.carryover) {
			await tx.delete(monthly_budgets).where(cell).run();
			return;
		}
		await tx
			.insert(monthly_budgets)
			.values({
				category_id: categoryId,
				month,
				amount,
				carryover: await inheritedCarryover(categoryId, month, tx),
			})
			.onConflictDoUpdate({
				target: [monthly_budgets.category_id, monthly_budgets.month],
				set: { amount: sql`excluded.amount` },
			})
			.run();
	});
}

/** Like Actual, the flag applies to this month and every later month. */
export async function setCategoryCarryover(
	categoryId: string,
	month: string,
	carryover: boolean,
) {
	const lastMonth =
		(
			await db
				.select({ month: sql<string>`max(${monthly_budgets.month})` })
				.from(monthly_budgets)
				.get()
		)?.month ?? month;
	await withTransaction(async (tx) => {
		for (const m of monthsBetween(
			month,
			lastMonth > month ? lastMonth : month,
		)) {
			await tx
				.insert(monthly_budgets)
				.values({ category_id: categoryId, month: m, amount: 0, carryover })
				.onConflictDoUpdate({
					target: [monthly_budgets.category_id, monthly_budgets.month],
					set: { carryover },
				})
				.run();
		}
	});
}

/** Moves `amount` cents of this month's budget out of one category, into
 * another one or back to To Budget. */
export async function transferBetweenCategories(
	fromId: string,
	toId: string,
	month: string,
	amount: number,
) {
	if (amount <= 0 || fromId === toId) {
		throw new UserError("Pick two different categories and an amount above 0");
	}
	await withTransaction(async (tx) => {
		await addToBudget(fromId, month, -amount, tx);
		if (toId !== TO_BUDGET) await addToBudget(toId, month, amount, tx);
	});
}

/** Holds `amount` cents for next month, capped at what's left to budget. */
export async function holdForNextMonth(
	month: string,
	amount: number,
): Promise<number> {
	const view = await getBudgetView(month);
	const available = view.toBudget + view.buffered;
	const buffered = Math.min(Math.max(amount, 0), Math.max(available, 0));
	await db
		.insert(budget_months)
		.values({ month, buffered })
		.onConflictDoUpdate({ target: budget_months.month, set: { buffered } })
		.run();
	return buffered;
}

export async function resetHold(month: string) {
	await db
		.update(budget_months)
		.set({ buffered: 0 })
		.where(eq(budget_months.month, month))
		.run();
}

export async function setCategoryRecurring(categoryId: string, amount: number) {
	const updated = await db
		.update(categories)
		.set({ recurring_amount: amount > 0 ? amount : null })
		.where(eq(categories.id, categoryId))
		.returning({ id: categories.id })
		.get();
	if (!updated) throw new UserError("Category not found.");
}

/** The month's budget view, with this month's recurring amounts filled in
 * first so the dashboard, budget page, goals and AI coach all agree. Other
 * months are read as they are. */
export async function getBudgetViewWithRecurring(month: string) {
	const view =
		month === getMonthKey() ? await applyRecurringBudgets(month) : undefined;
	return view ?? getBudgetView(month);
}

/** Once the month has income, tops each recurring category up to its amount
 * from To Budget, in budget order. After every one is fully funded the month
 * is marked filled, so later manual edits stick. Returns the view it computed
 * if that is still current. */
export async function applyRecurringBudgets(month: string) {
	const filled = (
		await db
			.select({ filled: budget_months.recurring_filled })
			.from(budget_months)
			.where(eq(budget_months.month, month))
			.get()
	)?.filled;
	if (filled) return;

	const view = await computeBudgetView(month);
	const recurring = view.groups
		.flatMap((group) => group.categories)
		.filter((category) => category.recurring > 0);
	if (view.income <= 0 || recurring.length === 0) return view;

	let available = Math.max(view.toBudget, 0);
	let short = false;
	const topUps: { id: string; amount: number }[] = [];
	for (const category of recurring) {
		const missing = Math.max(category.recurring - category.budgeted, 0);
		const amount = Math.min(missing, available);
		if (amount > 0) topUps.push({ id: category.id, amount });
		available -= amount;
		if (amount < missing) short = true;
	}
	if (short && topUps.length === 0) return view;

	await withTransaction(async (tx) => {
		for (const { id, amount } of topUps) {
			await addToBudget(id, month, amount, tx);
		}
		if (short) return;
		await tx
			.insert(budget_months)
			.values({ month, recurring_filled: true })
			.onConflictDoUpdate({
				target: budget_months.month,
				set: { recurring_filled: true },
			})
			.run();
	});
	return topUps.length === 0 ? view : undefined;
}
