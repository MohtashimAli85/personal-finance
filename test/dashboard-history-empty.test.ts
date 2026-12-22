import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

beforeAll(async () => {
	await createTestDb();
});

describe("a brand new user", () => {
	it("has no history and no period picker", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const { chartPeriodOptions, periodCharts, RECENT } = await import(
			"@/lib/chart-period"
		);
		const history = await getMonthlyHistory(new Date(2026, 11, 10));
		expect(history).toEqual({ currentMonth: "2026-12", months: [] });
		expect(chartPeriodOptions(history)).toEqual([]);
		const recent = periodCharts(history, RECENT);
		expect(recent.cashFlow).toHaveLength(6);
		expect(recent.netWorth).toHaveLength(12);
		expect(recent.spending).toEqual([]);
	});
});
