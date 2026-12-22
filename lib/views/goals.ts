import { getBudgetViewWithRecurring } from "@/lib/budget-mutations";
import { getGroupedCategories } from "@/lib/category";
import { getMonthKey } from "@/lib/date";
import { type GoalView, getGoals } from "@/lib/goal";

export type LinkableCategory = {
	id: string;
	name: string;
	groupName: string;
};

export type GoalsPageData = {
	goals: GoalView[];
	linkableCategories: LinkableCategory[];
	toBudget: number;
};

export async function loadGoalsPage(): Promise<GoalsPageData> {
	const budget = await getBudgetViewWithRecurring(getMonthKey());
	const goals = await getGoals({ includeArchived: true, budget });
	const linked = new Set(goals.map((goal) => goal.categoryId));
	const linkableCategories = (await getGroupedCategories())
		.filter((group) => !group.is_income)
		.flatMap((group) =>
			group.categories
				.filter((category) => !linked.has(category.id))
				.map((category) => ({
					id: category.id,
					name: category.name,
					groupName: group.name,
				})),
		);
	return { goals, linkableCategories, toBudget: budget.toBudget };
}
