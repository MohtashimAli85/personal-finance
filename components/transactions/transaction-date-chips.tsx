"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { dayLabel, parseDateKey, toDateKey } from "@/lib/date";
import { keepFocus } from "@/lib/keep-focus";
import { useDayKeys } from "./use-day-keys";

export default function TransactionDateChips({
	date,
	onDateChange,
	open,
	onOpenChange,
}: {
	date: string;
	onDateChange: (date: string) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { today, yesterday } = useDayKeys();
	const isToday = date === today;
	const isYesterday = date === yesterday;
	const isOther = !isToday && !isYesterday;
	const chipClass = "h-9 max-md:min-h-11 rounded-full px-3";

	return (
		<div className="flex flex-wrap gap-2">
			<Button
				type="button"
				size="sm"
				variant={isToday ? "default" : "outline"}
				className={chipClass}
				onMouseDown={keepFocus}
				onClick={() => onDateChange(today)}
			>
				Today
			</Button>
			<Button
				type="button"
				size="sm"
				variant={isYesterday ? "default" : "outline"}
				className={chipClass}
				onMouseDown={keepFocus}
				onClick={() => onDateChange(yesterday)}
			>
				Yesterday
			</Button>
			<Popover open={open} onOpenChange={onOpenChange}>
				<PopoverTrigger asChild>
					<Button
						type="button"
						size="sm"
						variant={isOther ? "default" : "outline"}
						className={chipClass}
					>
						{isOther && date ? dayLabel(date) : "Pick date"}
					</Button>
				</PopoverTrigger>
				<PopoverContent className="w-auto p-0" align="start">
					<Calendar
						mode="single"
						selected={parseDateKey(date)}
						onSelect={(picked) => {
							if (!picked) return;
							onDateChange(toDateKey(picked));
							onOpenChange(false);
						}}
						autoFocus
						required
					/>
				</PopoverContent>
			</Popover>
		</div>
	);
}
