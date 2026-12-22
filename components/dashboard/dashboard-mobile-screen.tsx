import {
	Banknote,
	ChevronRight,
	House,
	Landmark,
	ReceiptText,
	TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import BalanceCard from "@/components/dashboard/balance-card";
import CashFlowChart from "@/components/dashboard/cash-flow-chart";
import ChartCard from "@/components/dashboard/chart-card";
import DashboardChartsSection from "@/components/dashboard/dashboard-charts-section";
import DashboardMobileRow from "@/components/dashboard/dashboard-mobile-row";
import GoalsCard from "@/components/dashboard/goals-card";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import NetWorthChart from "@/components/dashboard/net-worth-chart";
import RecentTransactions from "@/components/dashboard/recent-transactions";
import SpendingByGroupChart from "@/components/dashboard/spending-by-group-chart";
import IconTile from "@/components/icon-tile";
import { Money } from "@/components/money";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import {
	Card,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { getHouseSpend } from "@/lib/dashboard";
import { plural } from "@/lib/helper";
import type { DashboardPageData } from "@/lib/views/dashboard";

export default function DashboardMobileScreen({
	monthName,
	monthYear,
	budget,
	summary,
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
	cashFlow,
	netWorthTrend,
	spendingByGroup,
	pendingBankCount,
}: DashboardPageData) {
	const netWorth = onBudget + offBudget;
	const houseSpend = getHouseSpend(budget, houseExcluded);
	const spentPct =
		summary.income > 0
			? Math.round((summary.expense / summary.income) * 100)
			: null;

	return (
		<PageContainer className="gap-3">
			<PageHeader
				title="Dashboard"
				description={`Your money in ${monthYear}`}
			/>

			<BalanceCard
				netWorth={netWorth}
				onBudget={onBudget}
				offBudget={offBudget}
				verifiedAt={verifiedAt}
				pendingTotal={pendingTotal}
			/>

			{pendingBankCount > 0 && (
				<Card className="gap-0 py-1">
					<DashboardMobileRow
						label={`${pendingBankCount} from your bank`}
						icon={<IconTile tone="green" icon={Landmark} />}
						value="Review"
						action={<ChevronRight className="size-4 text-muted-foreground" />}
						href="/bank-transactions"
					/>
				</Card>
			)}

			<div className="grid grid-cols-2 gap-2">
				<Link href="/budget" className="block min-w-0">
					<Card
						className="h-full gap-1 py-3 transition-colors hover:bg-muted/40"
						data-tour="left-to-plan"
					>
						<CardHeader className="gap-1 px-3">
							<CardDescription>Left to plan</CardDescription>
							<CardTitle
								data-money
								className={`text-lg font-semibold tabular-nums ${budget.toBudget < 0 ? "text-destructive" : "text-positive"}`}
							>
								<Money value={budget.toBudget} />
							</CardTitle>
						</CardHeader>
						<CardFooter className="flex-1 flex-col items-start gap-1 px-3 text-xs text-muted-foreground">
							{budget.toBudget < 0 ? (
								"Move money to cover it"
							) : (
								<span className="whitespace-nowrap">
									Budgeted <Money value={budget.budgeted} />
								</span>
							)}
							{budget.toBudget > 0 && (
								<span className="font-medium text-primary">Plan it →</span>
							)}
						</CardFooter>
					</Card>
				</Link>
				<Card className="h-full gap-1 py-3" data-tour="spent">
					<CardHeader className="gap-1 px-3">
						<CardDescription>Spent · {monthName}</CardDescription>
						<CardTitle
							data-money
							className="text-lg font-semibold tabular-nums"
						>
							<Money value={summary.expense} />
						</CardTitle>
					</CardHeader>
					<CardFooter className="flex-1 items-start px-3 text-xs text-muted-foreground">
						{spentPct === null ? "No income yet" : `${spentPct}% of income`}
					</CardFooter>
				</Card>
			</div>

			<Card className="gap-0 py-1">
				<DashboardMobileRow
					label={`Income · ${monthName}`}
					icon={<IconTile tone="teal" icon={Banknote} />}
					value={<Money value={summary.income} />}
					note={
						summary.income === 0 ? (
							"Add your salary with + when it arrives"
						) : (
							<>
								Net {net >= 0 && "+"}
								<Money value={net} />
							</>
						)
					}
				/>
				<DashboardMobileRow
					label="Spent today"
					icon={<IconTile tone="purple" icon={ReceiptText} />}
					value={<Money value={daily.today} />}
					note={
						<>
							Yesterday <Money value={daily.yesterday} /> · avg{" "}
							<Money value={daily.average} />
							/day
						</>
					}
				/>
				<DashboardMobileRow
					label={`House spend · ${monthName}`}
					icon={<IconTile tone="blue" icon={House} />}
					value={<Money value={houseSpend} />}
					note={
						houseExcluded.length > 0
							? `Skips ${plural(houseExcluded.length, "category", "categories")}`
							: "Counts every category"
					}
					action={<HouseSpendDialog excluded={houseExcluded} />}
				/>
				<DashboardMobileRow
					label={`Overspent · ${monthName}`}
					icon={<IconTile tone="orange" icon={TriangleAlert} />}
					value={overspent.planned ? <Money value={overspent.total} /> : "—"}
					note={
						!overspent.planned
							? "No plan yet · tap to make one"
							: overspent.worst
								? `${overspent.count} over · ${overspent.worst.name}`
								: "All categories on track"
					}
					href="/budget"
				/>
			</Card>

			<DashboardChartsSection
				title="Charts"
				description={`Cash flow, net worth and spending in ${monthName}`}
			>
				<ChartCard
					title="Cash flow"
					description="Income vs spent, last 6 months"
				>
					<CashFlowChart data={cashFlow} />
				</ChartCard>
				<ChartCard title="Net worth" description="All accounts, last 12 months">
					<NetWorthChart data={netWorthTrend} />
				</ChartCard>
				<ChartCard
					title="Spending by group"
					description={`Where your money went in ${monthName}`}
				>
					<SpendingByGroupChart data={spendingByGroup} />
				</ChartCard>
			</DashboardChartsSection>

			<RecentTransactions transactions={recentTransactions} />

			{goals.length > 0 && <GoalsCard goals={goals} />}
		</PageContainer>
	);
}
