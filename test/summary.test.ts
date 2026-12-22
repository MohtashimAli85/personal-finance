import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let accountId: string;

beforeAll(async () => {
	ctx = await createTestDb();
	const { category_group, categories, transactions } = ctx.schema;
	accountId = ctx.makeAccount({ name: "Wallet" });
	const incomeGroup = await ctx.db
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.get();
	const categoryId = async (name: string) => {
		const id = randomUUID();
		await ctx.db
			.insert(categories)
			.values({ id, name, group_id: incomeGroup?.id })
			.run();
		return id;
	};
	const startingBalance = await categoryId("Starting Balances");
	const salary = await categoryId("Salary");
	const rows: (Partial<typeof transactions.$inferInsert> & { date: string })[] =
		[
			{ deposit: 500_00, category_id: startingBalance, date: "2020-01-02" },
			{ payment: 100_00, category_id: startingBalance, date: "2020-01-03" },
			{ deposit: 1000_00, category_id: salary, date: "2020-01-15" },
			{ deposit: 200_00, date: "2020-01-16" },
			{ payment: 50_00, date: "2020-01-17" },
		];
	for (const row of rows) {
		await ctx.db
			.insert(transactions)
			.values({ id: randomUUID(), account_id: accountId, ...row })
			.run();
	}
});

describe("getSummary", () => {
	it("leaves a starting balance out of income and spending", async () => {
		const { getSummary } = await import("@/lib/summary");
		const summary = await getSummary("2020-01-01", "2020-01-03");
		expect(summary).toEqual({ income: 0, expense: 0 });
	});

	it("counts uncategorised transactions", async () => {
		const { getSummary } = await import("@/lib/summary");
		expect(await getSummary("2020-01-16", "2020-02-01")).toEqual({
			income: 200_00,
			expense: 50_00,
		});
	});

	it("counts normal income", async () => {
		const { getSummary } = await import("@/lib/summary");
		expect(await getSummary("2020-01-01", "2020-02-01")).toEqual({
			income: 1200_00,
			expense: 50_00,
		});
	});
});

describe("getMonthlyTotals", () => {
	it("leaves starting balances out of income and spending", async () => {
		const { getMonthlyTotals } = await import("@/lib/ai/finance-data");
		expect(await getMonthlyTotals("2020-01", "2020-01")).toEqual([
			{ month: "2020-01", income: 1200_00, expense: 50_00 },
		]);
	});
});
