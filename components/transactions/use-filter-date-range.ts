"use client";

import { addDays, subDays } from "date-fns";
import { useState } from "react";
import {
	formatShortDate,
	getMonthKey,
	getMonthRange,
	parseDateKey,
	prevMonthKey,
	toDateKey,
} from "@/lib/date";

type DateRangeValue = { from?: Date; to?: Date } | undefined;
type Preset = "thisMonth" | "lastMonth";

/** The filter's `to` is exclusive (rows before that day), so the calendar
 * shows `to - 1` as its last day. */
export function useFilterDateRange(
	from: string,
	to: string,
	onChange: (from: string, to: string) => void,
) {
	const [open, setOpen] = useState(false);
	const presets: Record<Preset, { start: string; end: string }> = {
		thisMonth: getMonthRange(getMonthKey()),
		lastMonth: getMonthRange(prevMonthKey(getMonthKey())),
	};
	const isPreset = (preset: Preset) =>
		from === presets[preset].start && to === presets[preset].end;
	const active: Preset | "pick" | null = isPreset("thisMonth")
		? "thisMonth"
		: isPreset("lastMonth")
			? "lastMonth"
			: from || to
				? "pick"
				: null;

	const lastDay = to ? toDateKey(subDays(parseDateKey(to), 1)) : "";
	const label = from
		? to
			? `${formatShortDate(from)} to ${formatShortDate(lastDay)}`
			: `From ${formatShortDate(from)}`
		: `Up to ${formatShortDate(lastDay)}`;

	const selected = {
		from: from ? parseDateKey(from) : undefined,
		to: to ? subDays(parseDateKey(to), 1) : undefined,
	};

	const pick = (range: DateRangeValue) => {
		if (!range?.from) return onChange("", "");
		const start = toDateKey(range.from);
		if (!range.to) return onChange(start, "");
		const end = toDateKey(range.to);
		onChange(start, toDateKey(addDays(range.to, 1)));
		if (end !== start) setOpen(false);
	};

	const applyPreset = (preset: Preset) =>
		onChange(presets[preset].start, presets[preset].end);

	return { active, open, setOpen, label, selected, pick, applyPreset };
}
