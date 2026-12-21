"use client";

import { format } from "date-fns";
import { useState } from "react";
import { getMonthKey, isMonthKey } from "@/lib/date";

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);

export function useGoalMonthPicker(
	value: string,
	onChange: (value: string) => void,
) {
	const currentMonth = getMonthKey();
	const currentYear = Number(currentMonth.slice(0, 4));
	const selectedYear = isMonthKey(value) ? Number(value.slice(0, 4)) : null;
	const [open, setOpen] = useState(false);
	const [year, setYear] = useState(currentYear);

	const handleOpenChange = (next: boolean) => {
		setOpen(next);
		if (next) setYear(selectedYear ?? currentYear);
	};

	const pick = (month: string) => {
		onChange(month);
		setOpen(false);
	};

	const months = MONTH_INDEXES.map((index) => {
		const key = `${year}-${String(index + 1).padStart(2, "0")}`;
		return {
			key,
			label: format(new Date(year, index, 1), "MMM"),
			disabled: key < currentMonth,
			selected: key === value,
		};
	});

	return {
		open,
		handleOpenChange,
		selected: isMonthKey(value),
		year,
		canGoPrev: year > currentYear,
		prevYear: () => setYear((current) => current - 1),
		nextYear: () => setYear((current) => current + 1),
		months,
		pick,
		clear: () => pick(""),
	};
}
