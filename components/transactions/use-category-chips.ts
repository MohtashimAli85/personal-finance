"use client";

import { useStore } from "@/context/store-context";

const CHIP_COUNT = 6;

export function useCategoryChips(selectedId?: string) {
	const groups = useStore((s) => s.groupedCategories);
	const frequentIds = useStore((s) => s.frequentCategoryIds);
	const expense = groups
		.filter((group) => !group.is_income && !group.hidden)
		.flatMap((group) => group.categories.filter((c) => !c.hidden));
	const byId = new Map(expense.map((category) => [category.id, category]));
	const ordered = [
		...frequentIds.flatMap((id) => byId.get(id) ?? []),
		...expense,
	];
	const chips = [...new Map(ordered.map((c) => [c.id, c])).values()].slice(
		0,
		CHIP_COUNT,
	);
	const selected = groups
		.flatMap((group) => group.categories)
		.find((category) => category.id === selectedId);
	const inChips = chips.some((category) => category.id === selectedId);
	const moreLabel = selected && !inChips ? selected.name : "More…";
	return { chips, selectedId, moreLabel };
}
