"use client";
import { Money } from "@/components/money";
import { cn } from "@/lib/tailwindcss/utils";

export default function DifferenceNote({
	value,
	className,
}: {
	value: number;
	className?: string;
}) {
	if (value === 0) {
		return (
			<span className={cn("text-xs text-muted-foreground", className)}>
				Matches the app
			</span>
		);
	}
	return (
		<span
			className={cn(
				"text-xs",
				value < 0 ? "text-destructive" : "text-positive",
				className,
			)}
		>
			<Money value={Math.abs(value)} /> {value < 0 ? "less" : "more"} than the
			app
		</span>
	);
}
