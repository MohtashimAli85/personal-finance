"use client";

import { lazy, Suspense } from "react";
import ChartCard from "@/components/dashboard/chart-card";
import ChartPeriodSelect from "@/components/dashboard/chart-period-select";
import { useChartPeriod } from "@/components/dashboard/use-chart-period";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardHistory } from "@/lib/chart-period";

const CashFlowChart = lazy(
	() => import("@/components/dashboard/cash-flow-chart"),
);
const NetWorthChart = lazy(
	() => import("@/components/dashboard/net-worth-chart"),
);
const SpendingByGroupChart = lazy(
	() => import("@/components/dashboard/spending-by-group-chart"),
);

const chartFallback = <Skeleton className="h-56 w-full" />;

export default function DashboardCharts({
	history,
	layout,
}: {
	history: DashboardHistory;
	layout: "desktop" | "mobile";
}) {
	const { options, period, setPeriod, charts } = useChartPeriod(history);
	const picker =
		options.length > 0 ? (
			<ChartPeriodSelect
				value={period}
				options={options}
				onValueChange={setPeriod}
				className={layout === "mobile" ? "h-11 w-full" : "w-44"}
			/>
		) : null;
	const cards = (
		<>
			<ChartCard title="Cash flow" description={charts.copy.cashFlow}>
				<Suspense fallback={chartFallback}>
					<CashFlowChart
						data={charts.cashFlow}
						emptyMessage={charts.copy.cashFlowEmpty}
					/>
				</Suspense>
			</ChartCard>
			<ChartCard title="Net worth" description={charts.copy.netWorth}>
				<Suspense fallback={chartFallback}>
					<NetWorthChart data={charts.netWorth} />
				</Suspense>
			</ChartCard>
			<ChartCard title="Spending by group" description={charts.copy.spending}>
				<Suspense fallback={chartFallback}>
					<SpendingByGroupChart
						data={charts.spending}
						emptyMessage={charts.copy.spendingEmpty}
					/>
				</Suspense>
			</ChartCard>
		</>
	);

	if (layout === "mobile") {
		return (
			<>
				{picker}
				{cards}
			</>
		);
	}

	return (
		<>
			<div className="flex items-center justify-between gap-3">
				<h2 className="text-lg font-semibold">Charts</h2>
				{picker}
			</div>
			<div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">{cards}</div>
		</>
	);
}
