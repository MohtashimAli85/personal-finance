"use client";

import { useEffect, useState } from "react";
import { getCategoryBudgetSuggestions } from "@/app/actions/budget/mutations";

export function useBudgetCategorySuggestions(
	categoryId: string,
	month: string,
) {
	const [suggestions, setSuggestions] = useState<{
		lastMonth: number;
		avg3Months: number;
	} | null>(null);

	useEffect(() => {
		let cancelled = false;
		void getCategoryBudgetSuggestions(categoryId, month).then((value) => {
			if (!cancelled) setSuggestions(value);
		});
		return () => {
			cancelled = true;
		};
	}, [categoryId, month]);

	return suggestions;
}
