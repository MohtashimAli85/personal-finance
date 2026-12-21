"use client";

import { toast } from "sonner";
import { setBudgetedAmount } from "@/app/actions/budget/mutations";
import { useServerAction } from "@/hooks/use-server-action";
import { getMonthKey } from "@/lib/date";
import type { GoalView } from "@/lib/goal";
import { formatMoney, fromCents } from "@/lib/money";

export function useGoalFunding(goal: GoalView) {
	const { isPending, run } = useServerAction();
	const requiredPerMonth = goal.requiredPerMonth ?? 0;
	const neededThisMonth = Math.max(
		requiredPerMonth - goal.budgetedThisMonth,
		0,
	);
	const canFund = goal.status === "behind" || goal.status === "to_do";

	const fund = () =>
		run(
			() =>
				setBudgetedAmount({
					categoryId: goal.categoryId,
					month: getMonthKey(),
					amount: fromCents(requiredPerMonth),
				}),
			() =>
				toast.success(
					`Budgeted ${formatMoney(neededThisMonth)} into "${goal.categoryName}"`,
				),
		);

	return { canFund, neededThisMonth, isPending, fund };
}
