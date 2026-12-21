"use client";

import { useState } from "react";
import {
	moveBudgetCategory,
	renameBudgetCategory,
	setCategoryRecurring,
} from "@/app/actions/budget/mutations";
import { toastOnError } from "@/lib/action-result";
import { fromCents, toCents } from "@/lib/money";

export function useBudgetCategoryForm(category: BudgetCategoryRow) {
	const [name, setName] = useState(category.name);
	const [recurring, setRecurring] = useState(
		String(fromCents(category.recurring)),
	);
	const [groupId, setGroupId] = useState(category.group_id);

	const save = (onSaved: () => void) => {
		const actions: Promise<unknown>[] = [];
		const trimmedName = name.trim();
		if (trimmedName && trimmedName !== category.name) {
			actions.push(
				toastOnError(
					renameBudgetCategory({ categoryId: category.id, name: trimmedName }),
				),
			);
		}
		const nextRecurring = Number(recurring || 0);
		if (toCents(nextRecurring) !== category.recurring) {
			actions.push(
				toastOnError(
					setCategoryRecurring({
						categoryId: category.id,
						amount: nextRecurring,
					}),
				),
			);
		}
		if (groupId !== category.group_id) {
			actions.push(
				toastOnError(moveBudgetCategory({ categoryId: category.id, groupId })),
			);
		}
		void Promise.all(actions).then(onSaved);
	};

	return { name, setName, recurring, setRecurring, groupId, setGroupId, save };
}
