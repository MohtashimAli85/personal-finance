import { addMonths, format } from "date-fns";
import { getMonthKey, monthsBetween, parseMonthKey } from "@/lib/date";

export type MonthHistory = {
	month: string;
	income: number;
	spent: number;
	netChange: number;
	groups: { id: string; name: string; spent: number }[];
};

export type DashboardHistory = {
	currentMonth: string;
	months: MonthHistory[];
};

export type ChartPeriodOption = { value: string; label: string };

export const RECENT = "recent";
export const ALL_TIME = "all";

const RECENT_CASH_FLOW_MONTHS = 6;
const RECENT_NET_WORTH_MONTHS = 12;

const shiftMonth = (month: string, delta: number) =>
	getMonthKey(addMonths(parseMonthKey(month), delta));

const yearOf = (month: string) => Number(month.slice(0, 4));

const monthLabel = (month: string, pattern: string) =>
	format(parseMonthKey(month), pattern);

const recentMonths = (currentMonth: string, count: number) =>
	monthsBetween(shiftMonth(currentMonth, 1 - count), currentMonth);

const firstMonthOf = ({ currentMonth, months }: DashboardHistory) =>
	months[0]?.month ?? currentMonth;

const yearMonths = (year: number, history: DashboardHistory) => {
	const first = firstMonthOf(history);
	const current = history.currentMonth;
	const start = yearOf(first) === year ? first : `${year}-01`;
	const end = yearOf(current) === year ? current : `${year}-12`;
	return monthsBetween(start, end);
};

const allMonths = (history: DashboardHistory) =>
	monthsBetween(firstMonthOf(history), history.currentMonth);

const yearsSince = (history: DashboardHistory) => {
	const years: number[] = [];
	for (
		let year = yearOf(history.currentMonth);
		year >= yearOf(firstMonthOf(history));
		year--
	) {
		years.push(year);
	}
	return years;
};

export function chartPeriodOptions(
	history: DashboardHistory,
): ChartPeriodOption[] {
	const first = history.months[0]?.month;
	const recentStart = shiftMonth(
		history.currentMonth,
		1 - RECENT_CASH_FLOW_MONTHS,
	);
	if (!first || first >= recentStart) return [];

	const years = yearsSince(history).map((year) => ({
		value: String(year),
		label: String(year),
	}));
	return [
		{ value: RECENT, label: "Recent" },
		...years,
		...(years.length > 1 ? [{ value: ALL_TIME, label: "All time" }] : []),
	];
}

export function rankSpending(groups: { name: string; spent: number }[]) {
	return groups
		.filter((group) => group.spent > 0)
		.sort((a, b) => b.spent - a.spent);
}

export type CashFlowPoint = { label: string; income: number; spent: number };
export type NetWorthPoint = { label: string; netWorth: number };
export type SpendingPoint = { name: string; spent: number };

export type PeriodCharts = {
	cashFlow: CashFlowPoint[];
	netWorth: NetWorthPoint[];
	spending: SpendingPoint[];
	copy: {
		cashFlow: string;
		cashFlowEmpty: string;
		netWorth: string;
		spending: string;
		spendingEmpty: string;
	};
};

export function periodCharts(
	history: DashboardHistory,
	period: string,
): PeriodCharts {
	const byMonth = new Map(history.months.map((m) => [m.month, m]));
	const monthsOf = (months: string[]) =>
		months.map((month) => byMonth.get(month)).filter((m) => m !== undefined);
	const sumFlows = (months: string[]) =>
		monthsOf(months).reduce(
			(total, m) => ({
				income: total.income + m.income,
				spent: total.spent + m.spent,
			}),
			{ income: 0, spent: 0 },
		);

	const isAll = period === ALL_TIME;
	const isRecent = period === RECENT;
	const year = isAll || isRecent ? null : Number(period);
	const current = history.currentMonth;
	const sinceLabel = monthLabel(firstMonthOf(history), "MMMM yyyy");

	const windowFor = (recentCount: number) => {
		if (isRecent) return recentMonths(current, recentCount);
		if (year !== null) return yearMonths(year, history);
		return allMonths(history);
	};

	const cashFlow: CashFlowPoint[] = isAll
		? yearsSince(history)
				.reverse()
				.map((y) => ({
					label: String(y),
					...sumFlows(yearMonths(y, history)),
				}))
		: windowFor(RECENT_CASH_FLOW_MONTHS).map((month) => ({
				label: monthLabel(month, "MMM"),
				...sumFlows([month]),
			}));

	const netWorthMonths = isRecent
		? recentMonths(current, RECENT_NET_WORTH_MONTHS)
		: windowFor(RECENT_NET_WORTH_MONTHS);
	const netWorthLabel = (month: string) =>
		monthLabel(month, isAll ? "MMM yy" : "MMM");
	let running = history.months
		.filter((m) => m.month < netWorthMonths[0])
		.reduce((sum, m) => sum + m.netChange, 0);
	const netWorth: NetWorthPoint[] = netWorthMonths.map((month) => {
		running += byMonth.get(month)?.netChange ?? 0;
		return { label: netWorthLabel(month), netWorth: running };
	});

	const totals = new Map<string, SpendingPoint>();
	for (const m of monthsOf(windowFor(1))) {
		for (const group of m.groups) {
			const total = totals.get(group.id) ?? { name: group.name, spent: 0 };
			total.spent += group.spent;
			totals.set(group.id, total);
		}
	}

	const yearLabel = year === null ? "" : String(year);
	const copy = isAll
		? {
				cashFlow: "Income vs spent, all years",
				cashFlowEmpty: "No income or spending yet.",
				netWorth: `All accounts, since ${sinceLabel}`,
				spending: `Where your money went since ${sinceLabel}`,
				spendingEmpty: `No spending since ${sinceLabel}.`,
			}
		: isRecent
			? {
					cashFlow: "Income vs spent, last 6 months",
					cashFlowEmpty: "No income or spending in the last 6 months.",
					netWorth: "All accounts, last 12 months",
					spending: `Where your money went in ${monthLabel(current, "MMMM")}`,
					spendingEmpty: "No spending yet this month.",
				}
			: {
					cashFlow: `Income vs spent in ${yearLabel}`,
					cashFlowEmpty: `No income or spending in ${yearLabel}.`,
					netWorth: `All accounts, in ${yearLabel}`,
					spending: `Where your money went in ${yearLabel}`,
					spendingEmpty: `No spending in ${yearLabel}.`,
				};

	return {
		cashFlow,
		netWorth,
		spending: rankSpending([...totals.values()]),
		copy,
	};
}
