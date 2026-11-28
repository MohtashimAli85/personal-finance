"use client";

import { useState } from "react";
import { useBudgetContext } from "@/context/budget-context";
import BudgetMobileActionBar from "./budget-mobile-action-bar";
import BudgetMobileList from "./budget-mobile-list";
import BudgetMobileToBudget from "./budget-mobile-to-budget";

export default function BudgetMobileScreen({ view }: { view: BudgetView }) {
	const { orderedGroups } = useBudgetContext();
	const [addGroupOpen, setAddGroupOpen] = useState(false);
	const [addCategoryGroupId, setAddCategoryGroupId] = useState<string | null>(
		null,
	);

	return (
		<div className="flex min-h-0 flex-1 flex-col pb-[calc(8.5rem+env(safe-area-inset-bottom))] md:hidden">
			<div className="flex flex-col gap-3 px-0 pt-1">
				<h1 className="text-xl font-semibold tracking-tight">Budget</h1>
				<BudgetMobileToBudget view={view} />
			</div>
			<BudgetMobileList
				onAddCategory={setAddCategoryGroupId}
				addCategoryGroupId={addCategoryGroupId}
				onAddCategoryDone={() => setAddCategoryGroupId(null)}
				addGroupOpen={addGroupOpen}
				onAddGroupOpenChange={setAddGroupOpen}
			/>
			<BudgetMobileActionBar
				onAddGroup={() => setAddGroupOpen(true)}
				onAddCategory={() => {
					const first = orderedGroups.find((g) => !g.is_income);
					if (first) setAddCategoryGroupId(first.id);
					else setAddGroupOpen(true);
				}}
			/>
		</div>
	);
}
