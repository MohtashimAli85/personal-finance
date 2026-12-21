"use client";

import { useState } from "react";
import { setBudgetedAmount } from "@/app/actions/budget/mutations";
import {
	overspentBy,
	previewAvailable,
} from "@/components/budget/budget-category-amounts";
import { budgetQuickSteps } from "@/components/budget/budget-quick-steps";
import { useBudgetCategorySuggestions } from "@/components/budget/use-budget-category-suggestions";
import { useStore } from "@/context/store-context";
import { useServerAction } from "@/hooks/use-server-action";
import { fromCents, toCents } from "@/lib/money";

export function useBudgetCategoryDrawer(
	category: BudgetCategoryRow,
	month: string,
) {
	const [amount, setAmount] = useState(String(fromCents(category.budgeted)));
	const suggestions = useBudgetCategorySuggestions(category.id, month);
	const { isPending, run } = useServerAction();
	const { currency } = useStore((state) => state.region);

	const draftCents = toCents(amount);
	const available = previewAvailable(
		category.balance,
		category.budgeted,
		draftCents,
	);
	const coverCents = overspentBy(available);

	const setDraftCents = (cents: number) =>
		setAmount(String(fromCents(Math.max(0, cents))));

	const suggestionAmounts = [
		{ label: "Same as last month", value: suggestions?.lastMonth },
		{ label: "Average of 3 months", value: suggestions?.avg3Months },
	]
		.filter((item) => item.value === undefined || item.value > 0)
		.map((item) => ({
			label: item.label,
			disabled: item.value === undefined,
			onSelect: () => setDraftCents(item.value ?? 0),
		}));

	const quickAmounts = [
		...budgetQuickSteps(currency).map((quick) => ({
			label: quick.label,
			disabled: false,
			onSelect: () => setDraftCents(draftCents + toCents(quick.step)),
		})),
		...suggestionAmounts,
	];

	const cover = () => setDraftCents(draftCents + coverCents);

	const save = (onDone: () => void) =>
		run(
			() =>
				setBudgetedAmount({
					categoryId: category.id,
					month,
					amount: amount || 0,
				}),
			onDone,
		);

	return {
		amount,
		setAmount,
		quickAmounts,
		available,
		coverCents,
		cover,
		save,
		isPending,
	};
}
