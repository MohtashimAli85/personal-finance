"use client";

import { reorderBudgetGroups } from "@/app/actions/budget/mutations";
import { useBudgetContext } from "@/context/budget-context";
import { toastOnError } from "@/lib/action-result";

export function useGroupMove(groupId: string) {
	const { orderedGroups, reorderGroups } = useBudgetContext();
	const expenseGroups = orderedGroups.filter((group) => !group.is_income);
	const index = expenseGroups.findIndex((group) => group.id === groupId);
	const canMoveUp = index > 0;
	const canMoveDown = index >= 0 && index < expenseGroups.length - 1;

	const move = (direction: -1 | 1) => {
		const next = [...expenseGroups];
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= next.length) return;
		const [moved] = next.splice(index, 1);
		next.splice(targetIndex, 0, moved);
		const ids = next.map((group) => group.id);
		reorderGroups(ids);
		void toastOnError(reorderBudgetGroups(ids));
	};

	return { canMoveUp, canMoveDown, move };
}
