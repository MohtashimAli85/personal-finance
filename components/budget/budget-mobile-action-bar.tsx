"use client";

import { addMonths, format } from "date-fns";
import { ChevronLeft, ChevronRight, Menu } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Switch } from "@/components/ui/switch";
import { useBudgetContext } from "@/context/budget-context";
import { useQueryState } from "@/hooks/use-query-state";
import { getMonthKey, parseMonthKey } from "@/lib/date";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import BudgetMonthDrawer from "./budget-month-drawer";
import { useCopyLastMonth } from "./use-copy-last-month";

export default function BudgetMobileActionBar({
	onAddGroup,
	onAddCategory,
}: {
	onAddGroup: () => void;
	onAddCategory: () => void;
}) {
	const { month, showHidden, setShowHidden } = useBudgetContext();
	const [, setMonth] = useQueryState("month");
	const selectedMonth = useMemo(() => parseMonthKey(month), [month]);
	const [monthOpen, setMonthOpen] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	useBackClose(menuOpen, () => setMenuOpen(false));
	const { hasLastMonth, isPending, copyLastMonth } = useCopyLastMonth();

	return (
		<>
			<div
				data-mobile-action-bar
				className="fixed inset-x-0 z-30 border-t bg-background/95 px-2 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
				style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
			>
				<div className="grid grid-cols-[3rem_1fr_3rem_3rem] items-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 min-h-11 min-w-11"
						aria-label="Previous month"
						onClick={() => setMonth(getMonthKey(addMonths(selectedMonth, -1)))}
					>
						<ChevronLeft className="size-4" />
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11 min-w-0 px-2 font-semibold"
						aria-label="Choose month"
						data-tour="budget-month"
						onClick={() => setMonthOpen(true)}
					>
						<span className="truncate">
							{format(selectedMonth, "MMMM yyyy")}
						</span>
					</Button>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 min-h-11 min-w-11"
						aria-label="Next month"
						onClick={() => setMonth(getMonthKey(addMonths(selectedMonth, 1)))}
					>
						<ChevronRight className="size-4" />
					</Button>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 min-h-11 min-w-11"
						aria-label="Budget menu"
						data-tour="budget-menu"
						onClick={() => setMenuOpen(true)}
					>
						<Menu className="size-4" />
					</Button>
				</div>
			</div>

			<BudgetMonthDrawer open={monthOpen} onOpenChange={setMonthOpen} />
			<ResponsiveSheet
				open={menuOpen}
				onOpenChange={setMenuOpen}
				title="Budget actions"
				description="Manage groups, categories, and view options."
			>
				<div className="space-y-2 py-1">
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11 w-full justify-start"
						onClick={() => {
							setMenuOpen(false);
							onAddGroup();
						}}
					>
						Add group
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11 w-full justify-start"
						onClick={() => {
							setMenuOpen(false);
							onAddCategory();
						}}
					>
						Add category
					</Button>
					{hasLastMonth && (
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11 w-full justify-start"
							disabled={isPending}
							onClick={() => {
								setMenuOpen(false);
								copyLastMonth();
							}}
						>
							Copy last month's budget
						</Button>
					)}
					<label
						htmlFor="mobile-show-hidden"
						className="flex min-h-11 items-center justify-between gap-3 rounded-md border px-3"
					>
						<span className="text-sm font-medium">Show hidden categories</span>
						<Switch
							id="mobile-show-hidden"
							aria-label="Show hidden categories"
							checked={showHidden}
							onCheckedChange={(checked) => setShowHidden(checked)}
						/>
					</label>
				</div>
			</ResponsiveSheet>
		</>
	);
}
