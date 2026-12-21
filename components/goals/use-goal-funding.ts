"use client";

import { toast } from "sonner";
import { setBudgetedAmount } from "@/app/actions/budget/mutations";
import { useServerAction } from "@/hooks/use-server-action";
import { getMonthKey } from "@/lib/date";
import type { GoalView } from "@/lib/goal";
import { formatMoney, fromCents } from "@/lib/money";

export function useGoalFunding(goal: GoalView, leftToPlan: number) {
	const { isPending, run } = useServerAction();
	const requiredPerMonth = goal.requiredPerMonth ?? 0;
	const neededThisMonth = Math.max(
		requiredPerMonth - goal.budgetedThisMonth,
		0,
	);
	const fundAmount = Math.min(neededThisMonth, Math.max(leftToPlan, 0));
	const fundable = goal.status === "behind" || goal.status === "to_do";
	const canFund = fundable && fundAmount > 0;
	const nothingLeft = fundable && neededThisMonth > 0 && leftToPlan <= 0;
	const isPartial = fundAmount < neededThisMonth;

	const fund = () =>
		run(
			() =>
				setBudgetedAmount({
					categoryId: goal.categoryId,
					month: getMonthKey(),
					amount: fromCents(goal.budgetedThisMonth + fundAmount),
				}),
			() =>
				toast.success(
					`Budgeted ${formatMoney(fundAmount)} into "${goal.categoryName}"`,
				),
		);

	return {
		canFund,
		neededThisMonth,
		fundAmount,
		isPartial,
		nothingLeft,
		isPending,
		fund,
	};
}
