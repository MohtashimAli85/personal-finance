import { format, formatDistanceToNow } from "date-fns";
import {
	ArrowDownLeft,
	ArrowUpRight,
	CalendarDays,
	House,
	Landmark,
	TriangleAlert,
	Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import VerifyBalanceDialog from "@/components/balance-check/verify-balance-dialog";
import CashFlowChart from "@/components/dashboard/cash-flow-chart";
import ChartCard from "@/components/dashboard/chart-card";
import GoalsCard from "@/components/dashboard/goals-card";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import NetWorthChart from "@/components/dashboard/net-worth-chart";
import RecentTransactions from "@/components/dashboard/recent-transactions";
import SpendingByGroupChart from "@/components/dashboard/spending-by-group-chart";
import StatCard from "@/components/dashboard/stat-card";
import { Money } from "@/components/money";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { getAccounts } from "@/lib/account";
import { getBalanceVerifiedAt, getPendingTotal } from "@/lib/balance-check";
import { getBudgetView } from "@/lib/budget";
import {
	getCashFlow,
	getDailySpend,
	getHouseSpend,
	getNetWorthTrend,
	getOverspent,
	getSpendingByGroup,
} from "@/lib/dashboard";
import { getMonthKey, getMonthRange } from "@/lib/date";
import { getGoals } from "@/lib/goal";
import { getHouseExcludedCategories } from "@/lib/settings";
import { getSummary } from "@/lib/summary";
import { getTransactions } from "@/lib/transaction";

export const metadata: Metadata = {
	title: "Dashboard",
	description: "Personal finance overview",
};

const sumBalances = (accounts: Account[]) =>
	accounts.reduce((sum, a) => sum + a.balance, 0);

const categoryCount = (count: number) =>
	`${count} ${count === 1 ? "category" : "categories"}`;

export default async function DashboardPage() {
	await connection();
	const month = getMonthKey();
	const monthName = format(new Date(), "MMMM");
	const { start, end } = getMonthRange(month);
	const accounts = await getAccounts();
	const summary = await getSummary(start, end);
	const budget = await getBudgetView(month);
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

	const header = (
		<PageHeader
			title="Dashboard"
			description={`Your money in ${format(new Date(), "MMMM yyyy")}`}
		/>
	);

	if (accounts.length === 0) {
		return (
			<PageContainer className="max-w-3xl">
				{header}
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Landmark />
						</EmptyMedia>
						<EmptyTitle>Add your first account</EmptyTitle>
						<EmptyDescription>
							Use Add account at the bottom of the sidebar and enter today's
							balance. Then this page shows your net worth, spending and budget
							at a glance.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			</PageContainer>
		);
	}

	return (
		<PageContainer className="gap-4">
			{header}
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					label="Net worth"
					value={onBudget + offBudget}
					icon={Landmark}
					footer={
						<div className="space-y-1">
							<div>
								On budget <Money value={onBudget} /> · Off budget{" "}
								<Money value={offBudget} />
							</div>
							<div className="flex items-center gap-1">
								{verifiedAt
									? `Verified ${formatDistanceToNow(new Date(verifiedAt), { addSuffix: true })}`
									: "Never verified"}{" "}
								·
								<VerifyBalanceDialog
									appTotal={onBudget + offBudget}
									pendingTotal={pendingTotal}
								/>
							</div>
						</div>
					}
				/>
				<StatCard
					label="To budget"
					value={budget.toBudget}
					icon={Wallet}
					href="/budget"
					valueClassName={
						budget.toBudget < 0 ? "text-destructive" : "text-positive"
					}
					footer={
						budget.toBudget < 0 ? (
							"Overbudgeted, move money to cover it"
						) : (
							<>
								Budgeted <Money value={budget.budgeted} /> in {monthName}
							</>
						)
					}
				/>
				<StatCard
					label={`Income · ${monthName}`}
					value={summary.income}
					icon={ArrowDownLeft}
					footer={
						<>
							Net {net >= 0 && "+"}
							<Money value={net} /> this month
						</>
					}
				/>
				<StatCard
					label={`Spent · ${monthName}`}
					value={summary.expense}
					icon={ArrowUpRight}
					footer={
						summary.income > 0
							? `${Math.round((summary.expense / summary.income) * 100)}% of income`
							: "No income yet this month"
					}
				/>
				<div className="sm:col-span-2">
					<StatCard
						label={`House spend · ${monthName}`}
						value={getHouseSpend(budget, houseExcluded)}
						icon={House}
						footer={
							<div className="flex items-center gap-1">
								{houseExcluded.length > 0
									? `Leaves out ${categoryCount(houseExcluded.length)}`
									: "Counts every category"}{" "}
								·
								<HouseSpendDialog excluded={houseExcluded} />
							</div>
						}
					/>
				</div>
				<StatCard
					label="Spent today"
					value={daily.today}
					icon={CalendarDays}
					footer={
						<>
							Yesterday <Money value={daily.yesterday} /> · avg{" "}
							<Money value={daily.average} />
							/day
						</>
					}
				/>
				<StatCard
					label={`Overspent · ${monthName}`}
					value={overspent.total}
					icon={TriangleAlert}
					href="/budget"
					valueClassName={
						overspent.count > 0 ? "text-destructive" : "text-positive"
					}
					footer={
						overspent.worst ? (
							<>
								{categoryCount(overspent.count)} over · {overspent.worst.name}{" "}
								<Money value={overspent.worst.balance} />
							</>
						) : (
							"All categories on track"
						)
					}
				/>
			</div>

			<div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
				<ChartCard
					title="Cash flow"
					description="Income vs spent, last 6 months"
				>
					<CashFlowChart data={await getCashFlow()} />
				</ChartCard>
				<ChartCard title="Net worth" description="All accounts, last 12 months">
					<NetWorthChart data={await getNetWorthTrend()} />
				</ChartCard>
				<ChartCard
					title="Spending by group"
					description={`Where your money went in ${monthName}`}
				>
					<SpendingByGroupChart data={getSpendingByGroup(budget)} />
				</ChartCard>
			</div>

			<RecentTransactions transactions={recentTransactions} />

			{goals.length > 0 && <GoalsCard goals={goals} />}
		</PageContainer>
	);
}
