"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBudgetContext } from "@/context/budget-context";
import BudgetCategoryDrawer from "./budget-category-drawer";
import BudgetGroupDrawer from "./budget-group-drawer";
import BudgetMobileEmpty from "./budget-mobile-empty";
import BudgetMobileGroup from "./budget-mobile-group";
import { useMobileBudgetSelection } from "./use-mobile-budget-selection";

export default function BudgetMobileList({
	onAddCategory,
	onAddGroup,
}: {
	onAddCategory: (groupId: string | null) => void;
	onAddGroup: () => void;
}) {
	const {
		month,
		orderedGroups,
		collapsedGroups,
		visibleGroups,
		visibleCategories,
		totals,
	} = useBudgetContext();
	const selection = useMobileBudgetSelection();
	const groups = visibleGroups(orderedGroups);
	const unplanned = totals.budgeted === 0;

	return (
		<div className="flex min-h-0 flex-1 flex-col px-0 pt-3">
			{groups.length === 0 ? (
				<BudgetMobileEmpty onAddGroup={onAddGroup} />
			) : (
				<div className="flex flex-col gap-3 pb-4">
					{groups.map((group) => (
						<BudgetMobileGroup
							key={group.id}
							group={group}
							collapsed={collapsedGroups[group.id] ?? false}
							categories={visibleCategories(group.categories)}
							unplanned={unplanned}
							onOpenCategory={selection.editCategory}
							onOpenGroupMenu={selection.openGroupMenu}
						/>
					))}
					<Button
						type="button"
						variant="outline"
						className="h-12 min-h-12 w-full"
						onClick={() => onAddCategory(null)}
					>
						<Plus className="size-4" />
						Add category
					</Button>
				</div>
			)}
			{selection.category && (
				<BudgetCategoryDrawer
					key={selection.category.id}
					category={selection.category}
					month={month}
					onClose={selection.closeCategory}
				/>
			)}
			{selection.group && (
				<BudgetGroupDrawer
					key={selection.group.id}
					group={selection.group}
					onClose={selection.closeGroupMenu}
					onAddCategory={(groupId) => {
						selection.closeGroupMenu();
						onAddCategory(groupId);
					}}
				/>
			)}
		</div>
	);
}
