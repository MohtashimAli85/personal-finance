"use client";

import { useState } from "react";
import { useStore } from "@/context/store-context";

export type Direction = "spent" | "received" | "transfer";

export function useTransactionDirection({
	initial,
	categoryId,
	onCategoryChange,
}: {
	initial: Direction;
	categoryId: string | null;
	onCategoryChange: (id: string | null) => void;
}) {
	const groups = useStore((s) => s.groupedCategories);
	const [direction, setDirection] = useState<Direction>(initial);
	const incomeIds = groups
		.filter((group) => group.is_income)
		.flatMap((group) => group.categories.filter((c) => !c.hidden))
		.map((category) => category.id);
	const isIncome = (id: string | null) => incomeIds.includes(id ?? "");

	const choose = (next: Direction) => {
		if (next === direction) return;
		setDirection(next);
		if (next === "received" && !isIncome(categoryId)) {
			onCategoryChange(incomeIds[0] ?? null);
		}
		if (next === "spent" && isIncome(categoryId)) onCategoryChange(null);
	};

	return { direction, choose };
}
