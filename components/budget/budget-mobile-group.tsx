"use client";

import { ChevronDown, ChevronRight, MoreHorizontal } from "lucide-react";
import { useRef } from "react";
import { Money } from "@/components/money";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Button } from "@/components/ui/button";
import { useBudgetContext } from "@/context/budget-context";
import { groupTone } from "@/lib/category-visual";
import { cn } from "@/lib/tailwindcss/utils";
import BudgetMobileRow from "./budget-mobile-row";
import BudgetSpentAmount from "./budget-spent-amount";
import { groupTotals, isSpendOnly } from "./group-totals";

const LONG_PRESS_MS = 450;

export default function BudgetMobileGroup({
	group,
	collapsed,
	categories,
	unplanned,
	onOpenCategory,
	onOpenGroupMenu,
}: {
	group: BudgetGroup;
	collapsed: boolean;
	categories: BudgetCategoryRow[];
	unplanned: boolean;
	onOpenCategory: (id: string) => void;
	onOpenGroupMenu: (id: string) => void;
}) {
	const { toggleCollapsed } = useBudgetContext();
	const { balance, spent } = groupTotals(group.categories);
	const spendOnly = isSpendOnly(unplanned, spent);
	const tone = groupTone(group);
	const longPressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
		undefined,
	);
	const longPressed = useRef(false);

	const clearLongPress = () => {
		if (longPressTimer.current) clearTimeout(longPressTimer.current);
		longPressTimer.current = undefined;
	};

	return (
		<section className={cn(group.hidden && "opacity-50")}>
			<div
				data-tour="budget-group"
				className="flex min-h-12 items-center gap-2 rounded-lg bg-muted/40 px-2"
			>
				<button
					type="button"
					className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
					aria-label={`${collapsed ? "Expand" : "Collapse"} ${group.name}`}
					onClick={() => {
						if (longPressed.current) {
							longPressed.current = false;
							return;
						}
						toggleCollapsed(group.id);
					}}
					onPointerDown={() => {
						longPressed.current = false;
						clearLongPress();
						longPressTimer.current = setTimeout(() => {
							longPressed.current = true;
							onOpenGroupMenu(group.id);
						}, LONG_PRESS_MS);
					}}
					onPointerMove={clearLongPress}
					onPointerUp={clearLongPress}
					onPointerCancel={clearLongPress}
				>
					{collapsed ? (
						<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
					) : (
						<ChevronDown className="size-4 shrink-0 text-muted-foreground" />
					)}
					<span
						aria-hidden="true"
						className={cn(
							"size-2.5 shrink-0 rounded-full",
							TONE_CLASS[tone].dot,
						)}
					/>
					<span className="min-w-0 flex-1 truncate font-semibold">
						{group.name}
					</span>
					{spendOnly ? (
						<BudgetSpentAmount
							amount={-spent}
							className="shrink-0 text-sm font-medium"
						/>
					) : (
						<Money
							value={balance}
							className={cn(
								"shrink-0 text-sm font-medium",
								balance > 0 && "text-positive",
								balance < 0 && "text-destructive",
								balance === 0 && "text-foreground",
							)}
						/>
					)}
				</button>
				{!group.is_income && (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-11 min-h-11 min-w-11 shrink-0"
						aria-label={`Actions for ${group.name}`}
						onClick={() => onOpenGroupMenu(group.id)}
					>
						<MoreHorizontal className="size-4" />
					</Button>
				)}
			</div>
			{!collapsed && (
				<div className="mt-1 flex flex-col">
					{categories.map((category) => (
						<BudgetMobileRow
							key={category.id}
							category={category}
							unplanned={unplanned}
							tone={tone}
							onOpen={onOpenCategory}
						/>
					))}
				</div>
			)}
		</section>
	);
}
