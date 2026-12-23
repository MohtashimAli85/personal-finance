import { useMemo, useState } from "react";
import {
	chartPeriodOptions,
	type DashboardHistory,
	periodCharts,
	RECENT,
} from "@/lib/chart-period";

export function useChartPeriod(history: DashboardHistory) {
	const [period, setPeriod] = useState(RECENT);
	const options = chartPeriodOptions(history);
	const charts = useMemo(
		() => periodCharts(history, period),
		[history, period],
	);
	return { options, period, setPeriod, charts };
}
