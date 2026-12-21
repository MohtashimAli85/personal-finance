"use client";

import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/helper";
import { cn } from "@/lib/tailwindcss/utils";

export default function BudgetCategoryAvailable({
	available,
	coverCents,
	onCover,
}: {
	available: number;
	coverCents: number;
	onCover: () => void;
}) {
	return (
		<div className="space-y-2">
			<div className="flex items-center justify-between gap-3 text-sm">
				<span className="text-muted-foreground">Available</span>
				<Money
					value={available}
					className={cn(
						"font-semibold",
						available > 0 && "text-positive",
						available < 0 && "text-destructive",
						available === 0 && "text-muted-foreground",
					)}
				/>
			</div>
			{coverCents > 0 && (
				<Button
					type="button"
					variant="outline"
					className="h-11 min-h-11 w-full text-destructive"
					onClick={onCover}
				>
					Cover {formatCurrency(coverCents)}
				</Button>
			)}
		</div>
	);
}
