import { getBudgetView } from "@/lib/budget";
import { applyRecurringBudgets } from "@/lib/budget-mutations";
import {
	COLLAPSED_COOKIE,
	parseCollapsed,
	SHOW_HIDDEN_COOKIE,
} from "@/lib/budget-view-prefs";
import { getMonthKey, isMonthKey } from "@/lib/date";

export type BudgetPageData = {
	month: string;
	budget: BudgetView;
	initialShowHidden: boolean;
	initialCollapsed: Record<string, boolean>;
};

export function readBudgetViewPrefs(
	cookieValue: (name: string) => string | undefined,
): {
	initialShowHidden: boolean;
	initialCollapsed: Record<string, boolean>;
} {
	return {
		initialShowHidden: cookieValue(SHOW_HIDDEN_COOKIE) === "1",
		initialCollapsed: parseCollapsed(cookieValue(COLLAPSED_COOKIE)),
	};
}

export async function loadBudgetPage(
	searchParams: SearchParams,
	prefs: {
		initialShowHidden: boolean;
		initialCollapsed: Record<string, boolean>;
	},
): Promise<BudgetPageData> {
	const monthParam = searchParams.month;
	const month =
		monthParam && isMonthKey(monthParam) ? monthParam : getMonthKey();
	if (month === getMonthKey()) await applyRecurringBudgets(month);
	const budget = await getBudgetView(month);
	return { month, budget, ...prefs };
}
