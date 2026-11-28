"use client";

import { useState } from "react";
import { useBudgetContext } from "@/context/budget-context";
import BudgetCategoryDrawer from "./budget-category-drawer";
import BudgetGroupDrawer from "./budget-group-drawer";
import BudgetMobileAddCategory from "./budget-mobile-add-category";
import BudgetMobileAddGroup from "./budget-mobile-add-group";
import BudgetMobileEmpty from "./budget-mobile-empty";
import BudgetMobileGroup from "./budget-mobile-group";

export default function BudgetMobileList({
	onAddCategory,
	addCategoryGroupId,
	onAddCategoryDone,
	addGroupOpen,
	onAddGroupOpenChange,
}: {
	onAddCategory: (groupId: string) => void;
	addCategoryGroupId: string | null;
	onAddCategoryDone: () => void;
	addGroupOpen: boolean;
	onAddGroupOpenChange: (open: boolean) => void;
}) {
	const {
		month,
		orderedGroups,
		collapsedGroups,
		visibleGroups,
		visibleCategories,
	} = useBudgetContext();
	const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
		null,
	);
	const [groupMenuId, setGroupMenuId] = useState<string | null>(null);

	const groups = visibleGroups(orderedGroups);
	const editingCategory =
		orderedGroups
			.flatMap((g) => g.categories)
			.find((c) => c.id === editingCategoryId) ?? null;
	const menuGroup = orderedGroups.find((g) => g.id === groupMenuId) ?? null;

	return (
		<div className="flex min-h-0 flex-1 flex-col px-4 pt-3">
			{groups.length === 0 ? (
				<BudgetMobileEmpty onAddGroup={() => onAddGroupOpenChange(true)} />
			) : (
				<div className="flex flex-col gap-3 pb-4">
					{groups.map((group) => (
						<BudgetMobileGroup
							key={group.id}
							group={group}
							collapsed={collapsedGroups[group.id] ?? false}
							categories={visibleCategories(group.categories)}
							onOpenCategory={setEditingCategoryId}
							onOpenGroupMenu={setGroupMenuId}
						/>
					))}
				</div>
			)}

			<BudgetCategoryDrawer
				category={editingCategory}
				month={month}
				open={editingCategoryId !== null}
				onOpenChange={(open) => {
					if (!open) setEditingCategoryId(null);
				}}
			/>
			<BudgetGroupDrawer
				group={menuGroup}
				open={groupMenuId !== null}
				onOpenChange={(open) => {
					if (!open) setGroupMenuId(null);
				}}
				onAddCategory={(groupId) => {
					setGroupMenuId(null);
					onAddCategory(groupId);
				}}
			/>
			<BudgetMobileAddCategory
				groupId={addCategoryGroupId}
				groups={orderedGroups.filter((g) => !g.is_income)}
				onOpenChange={(open) => {
					if (!open) onAddCategoryDone();
				}}
			/>
			<BudgetMobileAddGroup
				open={addGroupOpen}
				onOpenChange={onAddGroupOpenChange}
			/>
		</div>
	);
}
