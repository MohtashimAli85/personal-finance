"use client";

import BudgetTable from "@/app/budget/budget-table";
import MonthPicker from "@/app/budget/month-picker";
import BudgetTableMenu from "@/components/budget/budget-table-menu";
import QuickAdd from "@/components/budget/quick-add";
import ToBudgetSummary from "@/components/budget/to-budget-summary";
import PageHeader from "@/components/page-header";
import BudgetProvider from "@/context/budget-context";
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
						<ToBudgetSummary
							key={`${month}:${budget.toBudget}`}
							view={budget}
						/>
						<MonthPicker key={month} month={month} />
						<BudgetTableMenu />
					</PageHeader>
					<BudgetTable />
					<QuickAdd />
				</div>
			)}
		</BudgetProvider>
	);
}
