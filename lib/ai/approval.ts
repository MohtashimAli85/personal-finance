import { and, eq } from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { monthly_budgets } from "@/lib/db/schema";
import { getGoals } from "@/lib/goal";
import { formatMoney } from "@/lib/money";
import { DEFAULT_CURRENCY } from "@/lib/region";
import { getRegionSettings } from "@/lib/settings";
import { resolveCategory } from "./finance-data";
import type { WriteToolName } from "./tool-names";

const amount = async (cents: number) => {
	const { currency } = await getRegionSettings();
	return `${currency ?? DEFAULT_CURRENCY} ${formatMoney(cents)}`;
};

export async function describeGoalUpdate(goalId: string): Promise<string> {
	const goal = (await getGoals({ includeArchived: true })).find(
		(g) => g.id === goalId,
	);
	if (!goal) return "This goal doesn't exist, so the change will fail.";
	const deadline = goal.targetMonth ? ` by ${goal.targetMonth}` : "";
	return `Changes "${goal.name}" (currently ${await amount(goal.targetAmount)}${deadline}).`;
}

export async function describeBudgetChange(
	category: string,
	month: string,
	executor: Executor = db,
): Promise<string> {
	const ref = await resolveCategory(category, executor);
	if (!ref) return `There is no category named "${category}".`;
	const current =
		(
			await executor
				.select({ amount: monthly_budgets.amount })
				.from(monthly_budgets)
				.where(
					and(
						eq(monthly_budgets.category_id, ref.id),
						eq(monthly_budgets.month, month),
					),
				)
				.get()
		)?.amount ?? 0;
	const label = ref.group ? `${ref.group} / ${ref.name}` : ref.name;
	return `${label} currently has ${await amount(current)} budgeted for ${month}.`;
}

export function writeToolApproval() {
	return {
		createSavingsGoal: "user-approval",
		updateSavingsGoal: async (input: { goalId: string }) => ({
			type: "user-approval" as const,
			reason: await describeGoalUpdate(input.goalId),
		}),
		setBudgetAmount: async (input: { category: string; month: string }) => ({
			type: "user-approval" as const,
			reason: await describeBudgetChange(input.category, input.month),
		}),
	} as const satisfies Record<WriteToolName, unknown>;
}
