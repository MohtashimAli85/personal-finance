"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { createGoal, updateGoal } from "@/app/actions/goals/mutations";
import { getMonthKey, isMonthKey } from "@/lib/date";
import type { GoalView } from "@/lib/goal";
import { computeGoalProgress } from "@/lib/goal-progress";
import { type GoalInput, type GoalValues, goalSchema } from "@/lib/goal-schema";
import { plural } from "@/lib/helper";
import { formatMoney, fromCents, toCents } from "@/lib/money";

export const NEW_CATEGORY = "__new__";

function getMonthlyHint(
	targetAmount: string | number | undefined,
	targetMonth: string | undefined,
	goal?: GoalView,
): string | null {
	const targetCents = toCents(targetAmount);
	if (!(targetCents > 0) || !targetMonth || !isMonthKey(targetMonth)) {
		return null;
	}
	const { requiredPerMonth, monthsLeft } = computeGoalProgress({
		targetAmount: targetCents,
		available: goal?.saved ?? 0,
		budgetedThisMonth: goal?.budgetedThisMonth ?? 0,
		targetMonth,
		currentMonth: getMonthKey(),
	});
	if (!requiredPerMonth || !monthsLeft) return null;
	return `≈ ${formatMoney(requiredPerMonth)} a month for ${plural(monthsLeft, "month")}`;
}

export function useGoalForm(goal?: GoalView) {
	const [open, setOpen] = useState(false);
	const [showMore, setShowMore] = useState(false);
	const [formError, setFormError] = useState<string | null>(null);
	const [isPending, startTransition] = useTransition();
	const isEdit = Boolean(goal);

	const defaultValues: GoalInput = {
		name: goal?.name ?? "",
		targetAmount: goal ? String(fromCents(goal.targetAmount)) : "",
		targetMonth: goal?.targetMonth ?? "",
		categoryId: NEW_CATEGORY,
		notes: goal?.notes ?? "",
	};

	const form = useForm<GoalInput, unknown, GoalValues>({
		resolver: zodResolver(goalSchema),
		defaultValues,
	});

	const targetAmount = useWatch({
		control: form.control,
		name: "targetAmount",
	});
	const targetMonth = useWatch({ control: form.control, name: "targetMonth" });

	const submit = (values: GoalValues) => {
		setFormError(null);
		const payload: GoalInput = {
			...values,
			categoryId:
				values.categoryId === NEW_CATEGORY ? undefined : values.categoryId,
		};
		startTransition(async () => {
			const result = goal
				? await updateGoal({ ...payload, id: goal.id })
				: await createGoal(payload);
			if (result.success) {
				setOpen(false);
				return;
			}
			for (const [key, error] of Object.entries(result.errors ?? {})) {
				if (error) form.setError(key as keyof GoalInput, error);
			}
			setFormError(result.message ?? null);
		});
	};

	const handleOpenChange = (value: boolean) => {
		setOpen(value);
		if (value) {
			setFormError(null);
			form.reset(defaultValues);
		}
	};

	return {
		form,
		open,
		handleOpenChange,
		showMore,
		setShowMore,
		formError,
		isPending,
		isEdit,
		monthlyHint: getMonthlyHint(targetAmount, targetMonth, goal),
		onSubmit: form.handleSubmit(submit),
	};
}
