import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let accountId: string;

beforeAll(async () => {
	ctx = await createTestDb();
	accountId = ctx.makeAccount({ name: "Mixed" });
	const rows: Partial<typeof ctx.schema.transactions.$inferInsert>[] = [
		{ deposit: 1000, source: "manual", status: "cleared" },
		{ payment: 200, source: "manual", status: "pending" },
		{ payment: 5000, source: "email", status: "pending" },
		{ payment: 300, source: "email", status: "cleared" },
	];
	for (const row of rows) {
		await ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: randomUUID(),
				account_id: accountId,
				date: "2020-01-15",
				...row,
			})
			.run();
	}
});

describe("unreviewed bank imports", () => {
	it("are left out of the transaction totals but still counted", async () => {
		const { getTransactionTotals } = await import("@/lib/transaction");
		const totals = await getTransactionTotals({ accountId });
		expect(totals).toMatchObject({
			count: 4,
			pending: 2,
			payment: 500,
			deposit: 1000,
		});
	});

	it("are left out of the net worth trend", async () => {
		const { getMonthlyHistory } = await import("@/lib/dashboard");
		const { periodCharts, RECENT } = await import("@/lib/chart-period");
		const history = await getMonthlyHistory();
		expect(periodCharts(history, RECENT).netWorth.at(-1)?.netWorth).toBe(500);
	});

	it("are left out of the balance, manual pending is not", () => {
		expect(ctx.balanceOf(accountId)).toBe(500);
	});

	it("are left out of income and spending", async () => {
		const { getSummary } = await import("@/lib/summary");
		expect(await getSummary("2020-01-01", "2020-02-01")).toEqual({
			income: 1000,
			expense: 500,
		});
	});
});
