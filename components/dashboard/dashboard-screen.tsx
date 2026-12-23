import {
	ArrowDownLeft,
	ArrowUpRight,
	CalendarDays,
	House,
	Landmark,
	Plus,
	TriangleAlert,
	Wallet,
} from "lucide-react";
import AddAccount from "@/components/accounts/add-account";
import VerifyBalanceSheet from "@/components/balance-check/verify-balance-sheet";
import DashboardCharts from "@/components/dashboard/dashboard-charts";
import DashboardMobileScreen from "@/components/dashboard/dashboard-mobile-screen";
import DashboardResponsive from "@/components/dashboard/dashboard-responsive";
import { formatVerifiedAt } from "@/components/dashboard/format-verified-at";
import GoalsCard from "@/components/dashboard/goals-card";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import RecentTransactions from "@/components/dashboard/recent-transactions";
import StatCard from "@/components/dashboard/stat-card";
import { Money } from "@/components/money";
import { TONE_CLASS } from "@/components/note-tone-classes";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { getHouseSpend } from "@/lib/dashboard";
import type { DashboardPageData } from "@/lib/views/dashboard";

const categoryCount = (count: number) =>
	`${count} ${count === 1 ? "category" : "categories"}`;

export default function DashboardScreen({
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
}: DashboardPageData) {
	const header = (
		<PageHeader title="Dashboard" description={`Your money in ${monthYear}`} />
	);

	if (accounts.length === 0) {
		return (
			<PageContainer className="max-w-3xl">
				{header}
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon" className={TONE_CLASS.green.tile}>
							<Landmark />
						</EmptyMedia>
						<EmptyTitle>Add your first account</EmptyTitle>
						<EmptyDescription>
							Add an account with today's balance to see your net worth,
							spending and budget at a glance.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<AddAccount
							trigger={
								<Button className="h-11 min-h-11">
									<Plus /> Add account
								</Button>
							}
						/>
					</EmptyContent>
				</Empty>
			</PageContainer>
		);
	}

	const desktop = (
		<PageContainer className="gap-4">
			{header}
			<div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 sm:gap-4 xl:grid-cols-[repeat(4,minmax(0,1fr))]">
				<div className="col-span-2 sm:col-span-1">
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
									{formatVerifiedAt(verifiedAt, onBudget + offBudget)} ·
									<VerifyBalanceSheet pendingTotal={pendingTotal} />
								</div>
							</div>
						}
					/>
				</div>
				<StatCard
					label="Left to plan"
					value={budget.toBudget}
					icon={Wallet}
					href="/budget"
					valueClassName={
						budget.toBudget < 0 ? "text-destructive" : "text-positive"
					}
					footer={
						budget.toBudget < 0 ? (
							"Planned too much, move money to cover it"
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
				<div className="col-span-2 sm:col-span-2">
					<StatCard
						label={`House spend · ${monthName}`}
						value={getHouseSpend(budget, houseExcluded)}
						icon={House}
						footer={
							<div className="flex items-center gap-1">
								{houseExcluded.length > 0
									? `Skips ${categoryCount(houseExcluded.length)}`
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
					value={overspent.planned ? overspent.total : null}
					icon={TriangleAlert}
					href="/budget"
					valueClassName={
						!overspent.planned
							? undefined
							: overspent.count > 0
								? "text-destructive"
								: "text-positive"
					}
					footer={
						!overspent.planned ? (
							"No plan yet · tap to make one"
						) : overspent.worst ? (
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

			<DashboardCharts history={history} layout="desktop" />

			<RecentTransactions transactions={recentTransactions} />

			{goals.length > 0 && <GoalsCard goals={goals} />}
		</PageContainer>
	);
	return (
		<DashboardResponsive
			desktop={desktop}
			mobile={
				<DashboardMobileScreen
					monthName={monthName}
					monthYear={monthYear}
					accounts={accounts}
					summary={summary}
					budget={budget}
					recentTransactions={recentTransactions}
					goals={goals}
					onBudget={onBudget}
					offBudget={offBudget}
					net={net}
					daily={daily}
					houseExcluded={houseExcluded}
					overspent={overspent}
					verifiedAt={verifiedAt}
					pendingTotal={pendingTotal}
					history={history}
					pendingBankCount={pendingBankCount}
				/>
			}
		/>
	);
}
