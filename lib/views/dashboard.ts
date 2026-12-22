import { format } from "date-fns";
import { getAccounts } from "@/lib/account";
import { getBalanceVerifiedAt, getPendingTotal } from "@/lib/balance-check";
import { countPendingBankTransactions } from "@/lib/bank-transaction";
import { getBudgetViewWithRecurring } from "@/lib/budget-mutations";
import type { DashboardHistory } from "@/lib/chart-period";
import {
	getDailySpend,
	getMonthlyHistory,
	getOverspent,
} from "@/lib/dashboard";
import { getMonthKey, getMonthRange } from "@/lib/date";
import { type GoalView, getGoals } from "@/lib/goal";
import { getHouseExcludedCategories } from "@/lib/house-spend-categories";
import { getSummary } from "@/lib/summary";
import { getTransactions } from "@/lib/transaction";

export type DashboardPageData = {
	monthName: string;
	monthYear: string;
	accounts: Account[];
	summary: SummaryResponse;
	budget: BudgetView;
	recentTransactions: TransactionRow[];
	goals: GoalView[];
	onBudget: number;
	offBudget: number;
	net: number;
	daily: { today: number; yesterday: number; average: number };
	houseExcluded: string[];
	overspent: ReturnType<typeof getOverspent>;
	verifiedAt: string | null;
	pendingTotal: number;
	history: DashboardHistory;
	pendingBankCount: number;
};

const sumBalances = (accounts: Account[]) =>
	accounts.reduce((sum, a) => sum + a.balance, 0);

export async function loadDashboardPage(): Promise<DashboardPageData> {
	const month = getMonthKey();
	const now = new Date();
	const monthName = format(now, "MMMM");
	const monthYear = format(now, "MMMM yyyy");
	const { start, end } = getMonthRange(month);
	const accounts = await getAccounts();
	const summary = await getSummary(start, end);
	const budget = await getBudgetViewWithRecurring(month);
	const { data: recentTransactions } = await getTransactions({ limit: "10" });
	const goals = (await getGoals())
		.filter((goal) => !goal.achievedAt)
		.slice(0, 4);
	const onBudget = sumBalances(
		accounts.filter((a) => a.account_type === "on_budget"),
	);
	const offBudget = sumBalances(
		accounts.filter((a) => a.account_type === "off_budget"),
	);
	const net = summary.income - summary.expense;
	const daily = await getDailySpend();
	const houseExcluded = await getHouseExcludedCategories();
	const overspent = getOverspent(budget);
	const verifiedAt = await getBalanceVerifiedAt();
	const pendingTotal = await getPendingTotal();
	const history = await getMonthlyHistory();
	const pendingBankCount = await countPendingBankTransactions();

	return {
		monthName,
		monthYear,
		accounts,
		summary,
		budget,
		recentTransactions,
		goals,
		onBudget,
		offBudget,
		net,
		daily,
		houseExcluded,
		overspent,
		verifiedAt,
		pendingTotal,
		history,
		pendingBankCount,
	};
}
