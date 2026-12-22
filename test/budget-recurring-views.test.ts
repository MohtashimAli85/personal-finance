import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let dashboard: typeof import("@/lib/views/dashboard");
let budgetPage: typeof import("@/lib/views/budget");
const prefs = { initialShowHidden: false, initialCollapsed: {} };

beforeAll(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-10T12:00:00"));
	ctx = await createTestDb();
	dashboard = await import("@/lib/views/dashboard");
	budgetPage = await import("@/lib/views/budget");

	const { db, schema } = ctx;
	const incomeGroup = await db
		.select()
		.from(schema.category_group)
		.where(eq(schema.category_group.is_income, true))
		.get();
	const salary = randomUUID();
	await db
		.insert(schema.categories)
		.values({ id: salary, name: "Salary", group_id: incomeGroup?.id })
		.run();
	const groupId = randomUUID();
	await db
		.insert(schema.category_group)
		.values({ id: groupId, name: "Bills" })
		.run();
	await db
		.insert(schema.categories)
		.values({
			id: randomUUID(),
			name: "Rent",
			group_id: groupId,
			recurring_amount: 50_000,
		})
		.run();
	const account = ctx.makeAccount({ name: "Bank" });
	await db
		.insert(schema.transactions)
		.values({
			id: randomUUID(),
			account_id: account,
			category_id: salary,
			deposit: 100_000,
			date: "2026-12-01",
			status: "cleared",
		})
		.run();
});

afterAll(() => {
	vi.useRealTimers();
});

const rentLine = (budget: BudgetView) =>
	budget.groups
		.flatMap((group) => group.categories)
		.find((category) => category.name === "Rent");

describe("current month budget is the same on Dashboard and Budget", () => {
	it("fills recurring amounts before the first screen is opened", async () => {
		const dash = await dashboard.loadDashboardPage();
		const page = await budgetPage.loadBudgetPage({}, prefs);

		expect(dash.budget.budgeted).toBe(50_000);
		expect(dash.budget.toBudget).toBe(50_000);
		expect(page.budget.budgeted).toBe(dash.budget.budgeted);
		expect(page.budget.toBudget).toBe(dash.budget.toBudget);
		expect(rentLine(page.budget)?.budgeted).toBe(50_000);
	});

	it("changes nothing when the month is loaded again", async () => {
		const snapshot = async () => ({
			rows: await ctx.db.select().from(ctx.schema.monthly_budgets).all(),
			filled: await ctx.db.select().from(ctx.schema.budget_months).all(),
			view: (await dashboard.loadDashboardPage()).budget,
		});
		const before = await snapshot();
		await budgetPage.loadBudgetPage({}, prefs);
		const after = await snapshot();

		expect(after.rows).toEqual(before.rows);
		expect(after.filled).toEqual(before.filled);
		expect(after.view).toEqual(before.view);
		expect(before.filled).toEqual([
			expect.objectContaining({ month: "2026-12", recurring_filled: true }),
		]);
	});
});
