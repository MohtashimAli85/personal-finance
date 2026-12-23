"use client";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { ChartPeriodOption } from "@/lib/chart-period";

export default function ChartPeriodSelect({
	value,
	options,
	onValueChange,
	className,
}: {
	value: string;
	options: ChartPeriodOption[];
	onValueChange: (value: string) => void;
	className?: string;
}) {
	return (
		<Select value={value} onValueChange={onValueChange}>
			<SelectTrigger aria-label="Chart period" className={className}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem
						key={option.value}
						value={option.value}
						className="max-md:min-h-11"
					>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
