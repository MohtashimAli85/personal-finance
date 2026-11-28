"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBudgetContext } from "@/context/budget-context";
import { useQueryState } from "@/hooks/use-query-state";
import { getMonthKey, parseMonthKey } from "@/lib/date";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export default function BudgetMonthDrawer({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { month } = useBudgetContext();
	const [, setMonth] = useQueryState("month");
	const selectedMonth = useMemo(() => parseMonthKey(month), [month]);
	const [calendarMonth, setCalendarMonth] = useState(selectedMonth);
	const [prevOpen, setPrevOpen] = useState(open);
	const [prevMonth, setPrevMonth] = useState(month);
	const navigatingRef = useRef(false);

	if (open !== prevOpen || month !== prevMonth) {
		setPrevOpen(open);
		setPrevMonth(month);
		if (open) setCalendarMonth(selectedMonth);
	}

	useEffect(() => {
		if (open) navigatingRef.current = false;
	}, [open]);

	useBackClose(open, () => onOpenChange(false), {
		skipHistoryPop: () => navigatingRef.current,
	});

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title="Choose month"
			description="Pick a month to view your budget."
			contentClassName="md:max-w-sm"
			bodyClassName="px-0"
		>
			<div className="flex justify-center pb-2">
				<Calendar
					mode="single"
					showOutsideDays={false}
					captionLayout="dropdown"
					month={calendarMonth}
					selected={selectedMonth}
					onMonthChange={setCalendarMonth}
					onSelect={(date) => {
						if (!date) return;
						navigatingRef.current = true;
						setMonth(
							getMonthKey(new Date(date.getFullYear(), date.getMonth(), 1)),
						);
						onOpenChange(false);
					}}
				/>
			</div>
		</ResponsiveSheet>
	);
}
