"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { DATE_CHIP } from "./transaction-cells";
import { useFilterDateRange } from "./use-filter-date-range";

export default function TransactionFilterDateChips({
	from,
	to,
	onChange,
}: {
	from: string;
	to: string;
	onChange: (from: string, to: string) => void;
}) {
	const { active, open, setOpen, label, selected, pick, applyPreset } =
		useFilterDateRange(from, to, onChange);
	const variant = (chip: string) => (active === chip ? "default" : "outline");

	return (
		<div className="flex flex-wrap gap-2">
			<Button
				type="button"
				size="sm"
				variant={variant("thisMonth")}
				className={DATE_CHIP}
				onClick={() => applyPreset("thisMonth")}
			>
				This month
			</Button>
			<Button
				type="button"
				size="sm"
				variant={variant("lastMonth")}
				className={DATE_CHIP}
				onClick={() => applyPreset("lastMonth")}
			>
				Last month
			</Button>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<Button
						type="button"
						size="sm"
						variant={variant("pick")}
						className={DATE_CHIP}
					>
						{active === "pick" ? label : "Pick dates"}
					</Button>
				</PopoverTrigger>
				<PopoverContent className="w-auto p-0" align="start">
					<Calendar
						mode="range"
						selected={selected}
						onSelect={pick}
						numberOfMonths={1}
					/>
				</PopoverContent>
			</Popover>
		</div>
	);
}
