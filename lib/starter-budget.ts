import { eq } from "drizzle-orm";
import { BANK_CHARGES_CATEGORY } from "@/lib/bank-parsers/helpers";
import {
	insertBudgetCategory,
	insertBudgetGroup,
} from "@/lib/budget-structure";
import { withTransaction } from "@/lib/db";
import { categories, category_group } from "@/lib/db/schema";
import { seedHouseExcludedCategories } from "@/lib/house-spend-categories";
import { ensureIncomeCategories } from "@/lib/income-categories";
import type { Region } from "@/lib/region";

const HOUSE_SPEND = [
	"Rent",
	"Electricity",
	"Gas",
	"Utilities",
	"Internet & mobile",
	"Groceries",
];

const STARTER_BUDGETS: Record<Region, [group: string, names: string[]][]> = {
	pk: [
		["Everyday", ["Groceries", "Fast food", "Transport", "Shopping"]],
		[
			"Bills",
			[
				"Rent",
				"Electricity",
				"Gas",
				"Internet & mobile",
				BANK_CHARGES_CATEGORY,
			],
		],
		["Family", ["Family support", "Charity"]],
		["Savings", ["Emergency fund", "Eid"]],
	],
	intl: [
		["Everyday", ["Groceries", "Eating out", "Transport", "Shopping"]],
		[
			"Bills",
			["Rent", "Utilities", "Internet & mobile", BANK_CHARGES_CATEGORY],
		],
		["Family", ["Family support", "Gifts"]],
		["Savings", ["Emergency fund", "Holidays"]],
	],
};

export async function createStarterBudget(region: Region | null) {
	return withTransaction(async (tx) => {
		const hasExpenseCategory = await tx
			.select({ id: categories.id })
			.from(categories)
			.innerJoin(category_group, eq(categories.group_id, category_group.id))
			.where(eq(category_group.is_income, false))
			.limit(1)
			.get();
		if (hasExpenseCategory) return false;

		const groupIds = new Map(
			(
				await tx
					.select({ id: category_group.id, name: category_group.name })
					.from(category_group)
					.where(eq(category_group.is_income, false))
					.all()
			).map((group) => [group.name, group.id]),
		);
		const excluded: string[] = [];
		for (const [groupName, names] of STARTER_BUDGETS[region ?? "pk"]) {
			const groupId =
				groupIds.get(groupName) ?? (await insertBudgetGroup(tx, groupName));
			for (const name of names) {
				const categoryId = await insertBudgetCategory(tx, groupId, name);
				if (!HOUSE_SPEND.includes(name)) excluded.push(categoryId);
			}
		}
		await seedHouseExcludedCategories(excluded, tx);
		await ensureIncomeCategories(tx);
		return true;
	});
}
