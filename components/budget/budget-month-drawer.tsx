"use client";

import { useMemo, useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBudgetContext } from "@/context/budget-context";
import { useQueryState } from "@/hooks/use-query-state";
import { getMonthKey, parseMonthKey } from "@/lib/date";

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

	if (open !== prevOpen || month !== prevMonth) {
		setPrevOpen(open);
		setPrevMonth(month);
		if (open) setCalendarMonth(selectedMonth);
	}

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
