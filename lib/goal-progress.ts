import { isMonthKey, monthsBetween } from "@/lib/date";

export type GoalStatus =
	| "funded"
	| "on_track"
	| "to_do"
	| "behind"
	| "overdue"
	| "no_deadline";

export interface GoalProgress {
	saved: number;
	remaining: number;
	percent: number;
	monthsLeft: number | null;
	requiredPerMonth: number | null;
	budgetedThisMonth: number;
	status: GoalStatus;
}

export function computeGoalProgress(input: {
	targetAmount: number;
	available: number;
	budgetedThisMonth: number;
	targetMonth: string | null;
	currentMonth: string;
}): GoalProgress {
	const { targetAmount, available, budgetedThisMonth, targetMonth } = input;
	const saved = available;
	const remaining = Math.max(targetAmount - saved, 0);
	const percent =
		targetAmount > 0
			? Math.min(Math.max((saved / targetAmount) * 100, 0), 100)
			: 0;

	const monthsLeft =
		targetMonth && isMonthKey(targetMonth)
			? targetMonth >= input.currentMonth
				? monthsBetween(input.currentMonth, targetMonth).length
				: 0
			: null;

	const savedBeforeThisMonth = available - budgetedThisMonth;
	const requiredPerMonth =
		monthsLeft && monthsLeft > 0
			? Math.ceil(
					Math.max(targetAmount - savedBeforeThisMonth, 0) / monthsLeft / 100,
				) * 100
			: null;

	let status: GoalStatus;
	if (saved >= targetAmount) status = "funded";
	else if (monthsLeft === null) status = "no_deadline";
	else if (monthsLeft === 0) status = "overdue";
	else if (budgetedThisMonth >= (requiredPerMonth ?? 0)) status = "on_track";
	else if (budgetedThisMonth === 0 && monthsLeft > 1) status = "to_do";
	else status = "behind";

	return {
		saved,
		remaining,
		percent,
		monthsLeft,
		requiredPerMonth,
		budgetedThisMonth,
		status,
	};
}
