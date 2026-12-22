"use client";

import CategoryIcon from "@/components/category-icon";
import { Money } from "@/components/money";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Progress } from "@/components/ui/progress";
import type { NoteTone } from "@/lib/category-visual";
import { cn } from "@/lib/tailwindcss/utils";
import BudgetSpentAmount from "./budget-spent-amount";
import { isSpendOnly } from "./group-totals";

export default function BudgetMobileRow({
	category,
	onOpen,
	unplanned,
	tone,
}: {
	category: BudgetCategoryRow;
	onOpen: (id: string) => void;
	unplanned: boolean;
	tone: NoteTone;
}) {
	const spendOnly = isSpendOnly(unplanned, category.spent);
	const spent = Math.abs(Math.min(category.spent, 0));
	const progress =
		category.budgeted > 0
			? Math.min((spent / category.budgeted) * 100, 100)
			: spent > 0
				? 100
				: 0;
	const overspent = category.balance < 0;

	return (
		<button
			type="button"
			data-budget-category-id={category.id}
			data-tour="budget-category"
			className={cn(
				"flex min-h-14 w-full items-center gap-3 rounded-md px-0 py-2 text-left outline-none transition-colors focus-visible:bg-muted/50 active:bg-muted/50",
				category.hidden && "opacity-50",
			)}
			onClick={() => onOpen(category.id)}
			aria-label={`Edit budget for ${category.name}`}
		>
			<CategoryIcon tone={tone} name={category.name} />
			<div className="min-w-0 flex-1">
				<div className="whitespace-normal break-words font-medium leading-snug">
					{category.name}
				</div>
				<Progress
					value={progress}
					className={cn(
						"mt-2 h-1",
						spendOnly
							? TONE_CLASS.neutral.bar
							: overspent
								? "[&>[data-slot=progress-indicator]]:bg-destructive"
								: TONE_CLASS[tone].bar,
					)}
					aria-label={`${category.name} spent progress`}
				/>
			</div>
			<div className="shrink-0 pl-2 text-right">
				{spendOnly ? (
					<BudgetSpentAmount amount={spent} className="font-medium" />
				) : (
					<Money
						value={category.balance}
						className={cn(
							"font-medium",
							category.balance > 0 && "text-positive",
							category.balance < 0 && "text-destructive",
							category.balance === 0 && "text-muted-foreground",
						)}
					/>
				)}
			</div>
		</button>
	);
}
