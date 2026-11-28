"use client";

import { useEffect, useState } from "react";
import {
	getCategoryBudgetSuggestions,
	setBudgetedAmount,
} from "@/app/actions/budget/mutations";
import { useServerAction } from "@/hooks/use-server-action";
import { fromCents } from "@/lib/money";

type Suggestions = { lastMonth: number; avg3Months: number } | null;

export function useBudgetCategoryDrawer(
	category: BudgetCategoryRow | null,
	month: string,
	open: boolean,
) {
	const [amount, setAmount] = useState("0");
	const [suggestions, setSuggestions] = useState<Suggestions>(null);
	const [prevOpen, setPrevOpen] = useState(open);
	const [prevCategoryId, setPrevCategoryId] = useState(category?.id);
	const [prevMonth, setPrevMonth] = useState(month);
	const { isPending, run } = useServerAction();

	if (
		open !== prevOpen ||
		category?.id !== prevCategoryId ||
		month !== prevMonth
	) {
		setPrevOpen(open);
		setPrevCategoryId(category?.id);
		setPrevMonth(month);
		if (open && category) {
			setAmount(String(fromCents(category.budgeted)));
			setSuggestions(null);
		}
	}

	useEffect(() => {
		if (!open || !category) return;
		let cancelled = false;
		void getCategoryBudgetSuggestions(category.id, month).then((value) => {
			if (!cancelled) setSuggestions(value);
		});
		return () => {
			cancelled = true;
		};
	}, [open, category, month]);

	const setQuickAmount = (next: number) => {
		setAmount(String(Math.max(0, fromCents(next))));
	};

	const save = (onDone: () => void) => {
		if (!category) return;
		run(
			() =>
				setBudgetedAmount({
					categoryId: category.id,
					month,
					amount: amount || 0,
				}),
			onDone,
		);
	};

	return { amount, setAmount, suggestions, setQuickAmount, save, isPending };
}
