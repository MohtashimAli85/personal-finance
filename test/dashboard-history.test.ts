import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
const NOW = new Date(2026, 11, 10);

type Row = {
	account_id: string;
	date: string;
	deposit?: number;
	payment?: number;
	category_id?: string | null;
	transfer_id?: string;
	source?: "manual" | "email";
	status?: "pending" | "cleared";
};
const rows: Row[] = [];
const add = async (row: Row) => {
	rows.push(row);
	await ctx.db
		.insert(ctx.schema.transactions)
		.values({ id: randomUUID(), ...row })
		.run();
};

const countsInNetWorth = (row: Row) =>
	!(row.status === "pending" && row.source === "email");
const netWorthUpTo = (date: string) =>
	rows
		.filter((row) => row.date < date && countsInNetWorth(row))
		.reduce((sum, row) => sum + (row.deposit ?? 0) - (row.payment ?? 0), 0);

beforeAll(async () => {
	ctx = await createTestDb();
	const { db, schema } = ctx;
	const { category_group, categories } = schema;
	const incomeGroup = await db
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.get();
	const addGroup = async (name: string, hidden = false) => {
		const id = randomUUID();
		await db.insert(category_group).values({ id, name, hidden }).run();
		return id;
	};
	const addCategory = async (
		name: string,
		group_id: string,
		hidden = false,
	) => {
		const id = randomUUID();
		await db.insert(categories).values({ id, name, group_id, hidden }).run();
		return id;
	};
	const food = await addGroup("History food");
	const transport = await addGroup("History transport");
	const archive = await addGroup("History archive", true);
	const salary = await addCategory("History salary", incomeGroup?.id ?? "");
	const starting = await addCategory(
		"Starting Balances",
		incomeGroup?.id ?? "",
	);
	const groceries = await addCategory("History groceries", food);
	const fuel = await addCategory("History fuel", transport);
	const secret = await addCategory("History secret", food, true);
	const gym = await addCategory("History gym", archive);

	const wallet = ctx.makeAccount({ name: "Wallet" });
	const bank = ctx.makeAccount({ name: "Bank" });
	const brokerage = ctx.makeAccount({
		name: "Brokerage",
		account_type: "off_budget",
	});
	const transfer = randomUUID();

	await add({
		account_id: wallet,
		date: "2025-03-05",
		deposit: 1000_00,
		category_id: starting,
	});
	await add({
		account_id: wallet,
		date: "2025-03-10",
		deposit: 3000_00,
		category_id: salary,
	});
	await add({
		account_id: wallet,
		date: "2025-03-12",
		payment: 400_00,
		category_id: groceries,
	});
	await add({
		account_id: wallet,
		date: "2025-03-20",
		deposit: 50_00,
		category_id: groceries,
	});
	await add({
		account_id: wallet,
		date: "2025-04-02",
		payment: 80_00,
		category_id: null,
	});
	await add({
		account_id: wallet,
		date: "2025-04-15",
		payment: 120_00,
		category_id: fuel,
		source: "manual",
	});
	await add({
		account_id: wallet,
		date: "2025-04-16",
		payment: 60_00,
		category_id: secret,
	});
	await add({
		account_id: wallet,
		date: "2025-05-01",
		payment: 500_00,
		transfer_id: transfer,
	});
	await add({
		account_id: bank,
		date: "2025-05-01",
		deposit: 500_00,
		transfer_id: transfer,
	});
	await add({ account_id: brokerage, date: "2025-05-10", deposit: 2000_00 });
	await add({
		account_id: wallet,
		date: "2025-05-11",
		payment: 999_00,
		category_id: groceries,
		source: "email",
		status: "pending",
	});
	await add({
		account_id: bank,
		date: "2025-06-03",
		payment: 250_00,
		category_id: gym,
	});
	await add({
		account_id: wallet,
		date: "2025-12-28",
		payment: 300_00,
		category_id: groceries,
	});
	await add({
		account_id: bank,
		date: "2026-01-05",
		deposit: 3500_00,
		category_id: salary,
	});
	await add({
		account_id: wallet,
		date: "2026-06-15",
		payment: 45_00,
		category_id: fuel,
	});
	await add({
		account_id: wallet,
		date: "2026-11-20",
		payment: 70_00,
		category_id: groceries,
	});
	await add({
		account_id: wallet,
		date: "2026-12-03",
		payment: 15_00,
		category_id: groceries,
	});
	await add({
		account_id: wallet,
		date: "2027-01-02",
		payment: 999_00,
		category_id: groceries,
	});
});

describe("monthly history agrees with the Summary and the budget", () => {
	it.each([
		"2025-03",
		"2025-04",
		"2025-05",
		"2025-06",
		"2025-07",
		"2026-01",
		"2026-11",
		"2026-12",
	])("%s matches getSummary and getSpendingByGroup", async (month) => {
		const { getMonthlyHistory, getSpendingByGroup } = await import(
			"@/lib/dashboard"
		);
		const { getBudgetView } = await import("@/lib/budget");
		const { getSummary } = await import("@/lib/summary");
		const { getMonthRange } = await import("@/lib/date");
		const { rankSpending } = await import("@/lib/chart-period");

		const history = await getMonthlyHistory(NOW);
		const found = history.months.find((m) => m.month === month);
		const { start, end } = getMonthRange(month);

		expect({ income: found?.income ?? 0, expense: found?.spent ?? 0 }).toEqual(
			await getSummary(start, end),
		);
		expect(
			rankSpending(
				(found?.groups ?? []).map(({ name, spent }) => ({ name, spent })),
			),
		).toEqual(getSpendingByGroup(await getBudgetView(month)));
	});

	it("keeps hidden groups in the spending, as the budget does", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const history = await getMonthlyHistory(NOW);
		const june = history.months.find((m) => m.month === "2025-06");
		expect(june?.groups).toEqual([
			expect.objectContaining({ name: "History archive", spent: 250_00 }),
		]);
	});

	it("ignores future-dated months", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const history = await getMonthlyHistory(NOW);
		expect(history.currentMonth).toBe("2026-12");
		expect(history.months.at(-1)?.month).toBe("2026-12");
	});
});

describe("net worth", () => {
	it("at the end of a past year is every transaction up to that date", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const { periodCharts } = await import("@/lib/chart-period");
		const history = await getMonthlyHistory(NOW);
		expect(periodCharts(history, "2025").netWorth.at(-1)?.netWorth).toBe(
			netWorthUpTo("2026-01-01"),
		);
	});

	it("for Recent matches the sum of transactions up to each month", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const { periodCharts } = await import("@/lib/chart-period");
		const { getMonthRange } = await import("@/lib/date");
		const history = await getMonthlyHistory(NOW);
		const points = periodCharts(history, "recent").netWorth;
		expect(points).toHaveLength(12);
		points.forEach((point, index) => {
			const month = `2026-${String(index + 1).padStart(2, "0")}`;
			expect(point.netWorth).toBe(netWorthUpTo(getMonthRange(month).end));
		});
	});
});

describe("Recent is the same as before", () => {
	it("last six months of cash flow, twelve months of net worth and this month's groups", async () => {
		const { getMonthlyHistory, getSpendingByGroup } = await import(
			"@/lib/dashboard"
		);
		const { getBudgetView } = await import("@/lib/budget");
		const { getSummary } = await import("@/lib/summary");
		const { getMonthRange } = await import("@/lib/date");
		const { periodCharts, RECENT } = await import("@/lib/chart-period");
		const history = await getMonthlyHistory(NOW);
		const recent = periodCharts(history, RECENT);

		const lastSix = [
			"2026-07",
			"2026-08",
			"2026-09",
			"2026-10",
			"2026-11",
			"2026-12",
		];
		const labels = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
		for (const [index, month] of lastSix.entries()) {
			const { start, end } = getMonthRange(month);
			const summary = await getSummary(start, end);
			expect(recent.cashFlow[index]).toEqual({
				label: labels[index],
				income: summary.income,
				spent: summary.expense,
			});
		}
		expect(recent.spending).toEqual(
			getSpendingByGroup(await getBudgetView("2026-12")),
		);
	});
});
