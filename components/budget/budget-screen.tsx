"use client";

import BudgetTable from "@/app/budget/budget-table";
import MonthPicker from "@/app/budget/month-picker";
import NoBudgetAccountEmpty from "@/components/accounts/no-budget-account-empty";
import BudgetTableMenu from "@/components/budget/budget-table-menu";
import QuickAdd from "@/components/budget/quick-add";
import ToBudgetSummary from "@/components/budget/to-budget-summary";
import PageHeader from "@/components/page-header";
import BudgetProvider from "@/context/budget-context";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useHasBudgetAccount } from "@/hooks/use-has-budget-account";
import { useIsMobile } from "@/hooks/use-mobile";
import type { BudgetPageData } from "@/lib/views/budget";
import BudgetMobileScreen from "./budget-mobile-screen";

export default function BudgetScreen({
	month,
	budget,
	initialShowHidden,
	initialCollapsed,
}: BudgetPageData) {
	const isMobile = useIsMobile();
	const hasAccounts = useHasAccounts();
	const hasBudgetAccount = useHasBudgetAccount();
	const trackOnly = hasAccounts && !hasBudgetAccount;

	return (
		<BudgetProvider
			month={month}
			groups={budget.groups}
			totals={{
				budgeted: budget.budgeted,
				spent: budget.spent,
				balance: budget.balance,
			}}
			toBudget={budget.toBudget}
			incomeGroup={budget.incomeGroup}
			initialShowHidden={initialShowHidden}
			initialCollapsed={initialCollapsed}
		>
			{isMobile ? (
				<BudgetMobileScreen view={budget} />
			) : (
				<div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 overflow-hidden">
					<PageHeader title="Budget">
						{!trackOnly && (
							<ToBudgetSummary
								key={`${month}:${budget.toBudget}`}
								view={budget}
							/>
						)}
						<MonthPicker key={month} month={month} />
						<BudgetTableMenu />
					</PageHeader>
					{trackOnly && <NoBudgetAccountEmpty className="border p-4" />}
					<BudgetTable />
					<QuickAdd />
				</div>
			)}
		</BudgetProvider>
	);
}
