"use client";

import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { formatMonthLabel } from "./month-label";
import { useGoalMonthPicker } from "./use-goal-month-picker";

export function GoalMonthPicker({
	value,
	onChange,
	invalid,
}: {
	value: string;
	onChange: (value: string) => void;
	invalid?: boolean;
}) {
	const picker = useGoalMonthPicker(value, onChange);

	return (
		<Popover open={picker.open} onOpenChange={picker.handleOpenChange}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					aria-invalid={invalid}
					className="h-11 w-full justify-between font-normal md:h-8"
				>
					{picker.selected ? (
						formatMonthLabel(value)
					) : (
						<span className="text-muted-foreground">Pick a month</span>
					)}
					<CalendarIcon className="text-muted-foreground" />
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-64 p-3" align="end">
				<div className="mb-3 flex items-center justify-between">
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label="Previous year"
						disabled={!picker.canGoPrev}
						onClick={picker.prevYear}
					>
						<ChevronLeft />
					</Button>
					<span className="text-sm font-medium">{picker.year}</span>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label="Next year"
						onClick={picker.nextYear}
					>
						<ChevronRight />
					</Button>
				</div>
				<div className="grid grid-cols-3 gap-2">
					{picker.months.map((month) => (
						<Button
							key={month.key}
							type="button"
							size="sm"
							variant={month.selected ? "default" : "ghost"}
							disabled={month.disabled}
							onClick={() => picker.pick(month.key)}
						>
							{month.label}
						</Button>
					))}
				</div>
				{picker.selected && (
					<div className="mt-3 border-t pt-2">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="w-full"
							onClick={picker.clear}
						>
							Clear
						</Button>
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}
