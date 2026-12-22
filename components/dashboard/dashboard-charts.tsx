"use client";

import CashFlowChart from "@/components/dashboard/cash-flow-chart";
import ChartCard from "@/components/dashboard/chart-card";
import ChartPeriodSelect from "@/components/dashboard/chart-period-select";
import NetWorthChart from "@/components/dashboard/net-worth-chart";
import SpendingByGroupChart from "@/components/dashboard/spending-by-group-chart";
import { useChartPeriod } from "@/components/dashboard/use-chart-period";
import type { DashboardHistory } from "@/lib/chart-period";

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
				<CashFlowChart
					data={charts.cashFlow}
					emptyMessage={charts.copy.cashFlowEmpty}
				/>
			</ChartCard>
			<ChartCard title="Net worth" description={charts.copy.netWorth}>
				<NetWorthChart data={charts.netWorth} />
			</ChartCard>
			<ChartCard title="Spending by group" description={charts.copy.spending}>
				<SpendingByGroupChart
					data={charts.spending}
					emptyMessage={charts.copy.spendingEmpty}
				/>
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
