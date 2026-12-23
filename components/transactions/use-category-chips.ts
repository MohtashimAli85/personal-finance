"use client";

import { useStore } from "@/context/store-context";
import { categoryTone } from "@/lib/category-visual";
import { withoutStartingBalances } from "@/lib/starting-balance";
import type { Direction } from "./use-transaction-direction";

const CHIP_COUNT = 6;

export function useCategoryChips(
	selectedId: string | undefined,
	direction: Direction,
) {
	const groups = useStore((s) => s.groupedCategories);
	const frequentIds = useStore((s) => s.frequentCategoryIds);
	const received = direction === "received";
	const options = withoutStartingBalances(groups, selectedId)
		.filter((group) => !!group.is_income === received && !group.hidden)
		.flatMap((group) => group.categories.filter((c) => !c.hidden));
	const byId = new Map(options.map((category) => [category.id, category]));
	const ordered = [
		...frequentIds.flatMap((id) => byId.get(id) ?? []),
		...options,
	];
	const toneById = new Map(
		groups.flatMap((group) =>
			group.categories.map((c) => [c.id, categoryTone(group, c.name)] as const),
		),
	);
	const chips = [...new Map(ordered.map((c) => [c.id, c])).values()]
		.slice(0, CHIP_COUNT)
		.map((category) => ({
			...category,
			tone: toneById.get(category.id) ?? ("neutral" as const),
		}));
	const selected = groups
		.flatMap((group) => group.categories)
		.find((category) => category.id === selectedId);
	const inChips = chips.some((category) => category.id === selectedId);
	const moreSelected = !!selected && !inChips;
	const moreLabel = moreSelected ? selected.name : "More…";
	return { chips, selectedId, moreLabel, moreSelected };
}
