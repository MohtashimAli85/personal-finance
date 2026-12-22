import { eq } from "drizzle-orm";
import { insertBudgetCategory } from "@/lib/budget-structure";
import { db, type Executor } from "@/lib/db";
import { categories, category_group } from "@/lib/db/schema";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";

export const STARTER_INCOME_CATEGORIES = ["Salary", "Other income"];

export async function ensureIncomeGroupId(
	executor: Executor = db,
): Promise<string> {
	const existing = await executor
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.get();
	if (existing) return existing.id;
	const id = crypto.randomUUID();
	await executor
		.insert(category_group)
		.values({ id, name: "Income", is_income: true, sort_order: 9999 })
		.run();
	return id;
}

/** Adds Salary and Other income when the income group has nothing but
 * Starting Balances, so income lines have a real category. Once the user has
 * any other income category this does nothing. */
export async function ensureIncomeCategories(executor: Executor = db) {
	const incomeNames = await executor
		.select({ name: categories.name })
		.from(categories)
		.innerJoin(category_group, eq(categories.group_id, category_group.id))
		.where(eq(category_group.is_income, true))
		.all();
	if (incomeNames.some(({ name }) => name !== STARTING_BALANCE_CATEGORY)) {
		return;
	}
	const groupId = await ensureIncomeGroupId(executor);
	for (const name of STARTER_INCOME_CATEGORIES) {
		await insertBudgetCategory(executor, groupId, name);
	}
}
