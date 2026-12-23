import { describe, expect, it } from "vitest";
import {
	ALL_TIME,
	chartPeriodOptions,
	type DashboardHistory,
	type MonthHistory,
	periodCharts,
	RECENT,
} from "@/lib/chart-period";

const month = (
	key: string,
	values: Partial<Omit<MonthHistory, "month">> = {},
): MonthHistory => ({
	month: key,
	income: 0,
	spent: 0,
	netChange: 0,
	groups: [],
	...values,
});

const history = (
	currentMonth: string,
	months: MonthHistory[] = [],
): DashboardHistory => ({ currentMonth, months });

const values = (options: { value: string }[]) => options.map((o) => o.value);

describe("chartPeriodOptions", () => {
	it("hides the picker when all data is within the last six months", () => {
		expect(chartPeriodOptions(history("2026-12", [month("2026-07")]))).toEqual(
			[],
		);
	});

	it("shows the picker once data is older than the last six months", () => {
		expect(
			values(chartPeriodOptions(history("2026-12", [month("2026-06")]))),
		).toEqual([RECENT, "2026"]);
	});

	it("hides the picker for a brand new user and an empty database", () => {
		expect(chartPeriodOptions(history("2026-12"))).toEqual([]);
		expect(chartPeriodOptions(history("2026-12", [month("2026-12")]))).toEqual(
			[],
		);
	});

	it("lists each year back to the first year with data, then All time", () => {
		const options = chartPeriodOptions(history("2026-12", [month("2024-05")]));
		expect(options).toEqual([
			{ value: RECENT, label: "Recent" },
			{ value: "2026", label: "2026" },
			{ value: "2025", label: "2025" },
			{ value: "2024", label: "2024" },
			{ value: ALL_TIME, label: "All time" },
		]);
	});

	it("has no All time when all data is in one year", () => {
		expect(
			values(chartPeriodOptions(history("2026-12", [month("2026-02")]))),
		).toEqual([RECENT, "2026"]);
	});
});

describe("periodCharts for a year", () => {
	const data = history("2026-09", [
		month("2025-03", { income: 100_00, spent: 40_00, netChange: 60_00 }),
		month("2026-02", { income: 10_00, netChange: -5_00 }),
	]);

	it("runs from the first month with data in the first year", () => {
		const { cashFlow } = periodCharts(data, "2025");
		expect(cashFlow.map((p) => p.label)).toEqual([
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec",
		]);
		expect(cashFlow[0]).toEqual({ label: "Mar", income: 100_00, spent: 40_00 });
	});

	it("stops at this month in the current year", () => {
		const { cashFlow, netWorth } = periodCharts(data, "2026");
		expect(cashFlow.map((p) => p.label)).toEqual([
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
		]);
		expect(netWorth.at(-1)?.label).toBe("Sep");
	});

	it("shows zero for empty months and carries net worth forward", () => {
		const { cashFlow, netWorth } = periodCharts(data, "2026");
		expect(cashFlow[1]).toEqual({ label: "Feb", income: 10_00, spent: 0 });
		expect(cashFlow[2]).toEqual({ label: "Mar", income: 0, spent: 0 });
		expect(netWorth[1]).toEqual({ label: "Feb", netWorth: 55_00 });
		expect(netWorth[2]).toEqual({ label: "Mar", netWorth: 55_00 });
	});

	it("keeps net worth cumulative from the very beginning", () => {
		const earlier = history("2026-09", [
			month("2024-01", { netChange: 1000_00 }),
			month("2025-03", { netChange: -200_00 }),
		]);
		const { netWorth } = periodCharts(earlier, "2025");
		expect(netWorth[0]).toEqual({ label: "Jan", netWorth: 1000_00 });
		expect(netWorth[2]).toEqual({ label: "Mar", netWorth: 800_00 });
	});

	it("sums spending by group over the year and drops groups at zero or below", () => {
		const grouped = history("2026-09", [
			month("2025-03", {
				groups: [
					{ id: "food", name: "Food", spent: 100_00 },
					{ id: "refund", name: "Refunds", spent: -20_00 },
				],
			}),
			month("2025-04", {
				groups: [
					{ id: "food", name: "Food", spent: -30_00 },
					{ id: "fuel", name: "Fuel", spent: 50_00 },
				],
			}),
			month("2026-01", {
				groups: [{ id: "food", name: "Food", spent: 999_00 }],
			}),
		]);
		expect(periodCharts(grouped, "2025").spending).toEqual([
			{ name: "Food", spent: 70_00 },
			{ name: "Fuel", spent: 50_00 },
		]);
	});

	it("describes the year in plain words", () => {
		expect(periodCharts(data, "2025").copy).toEqual({
			cashFlow: "Income vs spent in 2025",
			cashFlowEmpty: "No income or spending in 2025.",
			netWorth: "All accounts, in 2025",
			spending: "Where your money went in 2025",
			spendingEmpty: "No spending in 2025.",
		});
	});
});

describe("periodCharts for All time", () => {
	const data = history("2026-12", [
		month("2024-05", { income: 500_00, spent: 100_00, netChange: 400_00 }),
		month("2026-03", { income: 200_00, spent: 50_00, netChange: 150_00 }),
	]);

	it("has one cash flow pair per year", () => {
		expect(periodCharts(data, ALL_TIME).cashFlow).toEqual([
			{ label: "2024", income: 500_00, spent: 100_00 },
			{ label: "2025", income: 0, spent: 0 },
			{ label: "2026", income: 200_00, spent: 50_00 },
		]);
	});

	it("has monthly net worth from the first month with data to now", () => {
		const { netWorth } = periodCharts(data, ALL_TIME);
		expect(netWorth).toHaveLength(32);
		expect(netWorth[0]).toEqual({ label: "May 24", netWorth: 400_00 });
		expect(netWorth.at(-1)).toEqual({ label: "Dec 26", netWorth: 550_00 });
	});

	it("describes all time in plain words", () => {
		const { copy } = periodCharts(data, ALL_TIME);
		expect(copy.cashFlow).toBe("Income vs spent, all years");
		expect(copy.netWorth).toBe("All accounts, since May 2024");
		expect(copy.spending).toBe("Where your money went since May 2024");
		expect(copy.spendingEmpty).toBe("No spending since May 2024.");
	});
});

describe("periodCharts for Recent", () => {
	const data = history("2026-12", [
		month("2026-07", { income: 100_00, spent: 10_00, netChange: 90_00 }),
		month("2026-12", {
			spent: 25_00,
			netChange: -25_00,
			groups: [{ id: "food", name: "Food", spent: 25_00 }],
		}),
	]);

	it("is six months of cash flow, twelve of net worth and this month's groups", () => {
		const recent = periodCharts(data, RECENT);
		expect(recent.cashFlow.map((p) => p.label)).toEqual([
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec",
		]);
		expect(recent.cashFlow[0]).toEqual({
			label: "Jul",
			income: 100_00,
			spent: 10_00,
		});
		expect(recent.netWorth).toHaveLength(12);
		expect(recent.netWorth.at(-1)).toEqual({ label: "Dec", netWorth: 65_00 });
		expect(recent.spending).toEqual([{ name: "Food", spent: 25_00 }]);
	});

	it("keeps the original wording", () => {
		expect(periodCharts(data, RECENT).copy).toEqual({
			cashFlow: "Income vs spent, last 6 months",
			cashFlowEmpty: "No income or spending in the last 6 months.",
			netWorth: "All accounts, last 12 months",
			spending: "Where your money went in December",
			spendingEmpty: "No spending yet this month.",
		});
	});
});
