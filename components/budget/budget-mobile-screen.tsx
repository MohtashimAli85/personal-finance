"use client";

import { useState } from "react";
import NoAccountEmpty from "@/components/accounts/no-account-empty";
import NoBudgetAccountEmpty from "@/components/accounts/no-budget-account-empty";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useHasBudgetAccount } from "@/hooks/use-has-budget-account";
import BudgetMobileActionBar from "./budget-mobile-action-bar";
import BudgetMobileAddCategory from "./budget-mobile-add-category";
import BudgetMobileAddGroup from "./budget-mobile-add-group";
import BudgetMobileList from "./budget-mobile-list";
import BudgetMobileToBudget from "./budget-mobile-to-budget";

export default function BudgetMobileScreen({ view }: { view: BudgetView }) {
	const hasAccounts = useHasAccounts();
	const hasBudgetAccount = useHasBudgetAccount();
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
				<h1 className="font-display text-xl font-semibold tracking-tight">
					Budget
				</h1>
				{!hasAccounts ? (
					<NoAccountEmpty
						className="border-0 p-0"
						description="Add your bank or cash balance, then split it across these categories."
					/>
				) : hasBudgetAccount ? (
					<BudgetMobileToBudget view={view} />
				) : (
					<NoBudgetAccountEmpty className="border-0 p-0" />
				)}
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
