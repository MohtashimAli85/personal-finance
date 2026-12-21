"use client";

import { useState } from "react";
import { useBudgetContext } from "@/context/budget-context";

export function useMobileBudgetSelection() {
	const { orderedGroups } = useBudgetContext();
	const [categoryId, setCategoryId] = useState<string | null>(null);
	const [groupId, setGroupId] = useState<string | null>(null);

	const category =
		orderedGroups
			.flatMap((group) => group.categories)
			.find((row) => row.id === categoryId) ?? null;
	const group = orderedGroups.find((row) => row.id === groupId) ?? null;

	return {
		category,
		group,
		editCategory: setCategoryId,
		closeCategory: () => setCategoryId(null),
		openGroupMenu: setGroupId,
		closeGroupMenu: () => setGroupId(null),
	};
}
