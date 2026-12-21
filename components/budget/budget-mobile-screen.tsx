"use client";

import { useState } from "react";
import BudgetMobileActionBar from "./budget-mobile-action-bar";
import BudgetMobileAddCategory from "./budget-mobile-add-category";
import BudgetMobileAddGroup from "./budget-mobile-add-group";
import BudgetMobileList from "./budget-mobile-list";
import BudgetMobileToBudget from "./budget-mobile-to-budget";

export default function BudgetMobileScreen({ view }: { view: BudgetView }) {
	const [addGroupOpen, setAddGroupOpen] = useState(false);
	const [addCategoryOpen, setAddCategoryOpen] = useState(false);
	const [addCategoryGroupId, setAddCategoryGroupId] = useState<string | null>(
		null,
	);

	const openAddCategory = (groupId: string | null) => {
		setAddCategoryGroupId(groupId);
		setAddCategoryOpen(true);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col pb-[calc(8.5rem+env(safe-area-inset-bottom))] md:hidden">
			<div className="flex flex-col gap-3 px-0 pt-1">
				<h1 className="text-xl font-semibold tracking-tight">Budget</h1>
				<BudgetMobileToBudget view={view} />
			</div>
			<BudgetMobileList
				onAddCategory={openAddCategory}
				onAddGroup={() => setAddGroupOpen(true)}
			/>
			<BudgetMobileActionBar
				onAddGroup={() => setAddGroupOpen(true)}
				onAddCategory={() => openAddCategory(null)}
			/>
			<BudgetMobileAddCategory
				open={addCategoryOpen}
				groupId={addCategoryGroupId}
				onOpenChange={setAddCategoryOpen}
			/>
			<BudgetMobileAddGroup
				open={addGroupOpen}
				onOpenChange={setAddGroupOpen}
			/>
		</div>
	);
}
