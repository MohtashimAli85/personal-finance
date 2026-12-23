import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let budget: typeof import("@/lib/budget");
let accountReads: typeof import("@/lib/account");
let accountWrites: typeof import("@/lib/account-mutations");
let transactionWrites: typeof import("@/lib/transaction-mutations");
let amounts: typeof import("@/lib/budget-mutations");
let actions: typeof import("@/app/actions/accounts/mutations");
let date: typeof import("@/lib/date");
let month: string;
let lastMonth: string;
let today: string;
let categoryId: string;

beforeAll(async () => {
	ctx = await createTestDb();
	budget = await import("@/lib/budget");
	accountReads = await import("@/lib/account");
	accountWrites = await import("@/lib/account-mutations");
	transactionWrites = await import("@/lib/transaction-mutations");
	amounts = await import("@/lib/budget-mutations");
	actions = await import("@/app/actions/accounts/mutations");
	date = await import("@/lib/date");
	month = date.getMonthKey();
	lastMonth = date.prevMonthKey(month);
	today = date.toDateKey(new Date());
	const groupId = randomUUID();
	categoryId = randomUUID();
	await ctx.db
		.insert(ctx.schema.category_group)
		.values({ id: groupId, name: "Everyday Test" })
		.run();
	await ctx.db
		.insert(ctx.schema.categories)
		.values({ id: categoryId, name: "Food Test", group_id: groupId })
		.run();
});

beforeEach(async () => {
	const { db, schema } = ctx;
	await db.delete(schema.transactions).run();
	await db.delete(schema.monthly_budgets).run();
	await db.delete(schema.budget_months).run();
	await db.delete(schema.accounts).run();
});

const create = (name: string, startingBalance: number, offBudget: boolean) =>
	accountWrites.createAccountRecord({ name, startingBalance, offBudget });

const spend = (
	accountId: string,
	day: string,
	payment: number,
	category: string | null = categoryId,
) =>
	transactionWrites.createTransactionRecord({
		account_id: accountId,
		category_id: category,
		payment,
		date: day,
	});

const view = () => budget.computeBudgetView(month);

const switchTo = (id: string, type: "on_budget" | "off_budget") =>
	accountWrites.setAccountTypeRecord(id, type);

describe("changing an account between budget and track only", () => {
	it("counts the starting balance once in the budget and restores exactly", async () => {
		const savings = await create("Savings", 5_000_00, true);
		const before = await view();
		expect(before.toBudget).toBe(0);

		await switchTo(savings, "on_budget");
		expect((await view()).toBudget).toBe(5_000_00);
		expect(ctx.balanceOf(savings)).toBe(5_000_00);

		await switchTo(savings, "off_budget");
		expect(await view()).toEqual(before);
	});

	it("changes earlier months for an account that started earlier", async () => {
		const savings = await create("Savings", 1_000_00, true);
		await ctx.db
			.update(ctx.schema.transactions)
			.set({ date: `${lastMonth}-05` })
			.where(eq(ctx.schema.transactions.account_id, savings))
			.run();
		await spend(savings, `${lastMonth}-10`, 200_00);
		const before = await view();
		const previousBefore = await budget.computeBudgetView(lastMonth);
		expect(await accountReads.getBudgetSwitchInfo(savings)).toEqual({
			earlier: 2,
			uncategorized: 0,
		});

		await switchTo(savings, "on_budget");
		expect((await budget.computeBudgetView(lastMonth)).toBudget).toBe(1_000_00);
		expect((await view()).toBudget).toBe(800_00);

		await switchTo(savings, "off_budget");
		expect(await view()).toEqual(before);
		expect(await budget.computeBudgetView(lastMonth)).toEqual(previousBefore);
	});

	it("reports payments without a category and leaves them out of Left to plan", async () => {
		const savings = await create("Savings", 1_000_00, true);
		await spend(savings, today, 100_00, null);
		expect(await accountReads.getBudgetSwitchInfo(savings)).toEqual({
			earlier: 0,
			uncategorized: 1,
		});

		await switchTo(savings, "on_budget");
		const after = await view();
		expect(after.toBudget).toBe(1_000_00);
		expect(after.uncategorizedActivity).toBe(100_00);
	});

	it("stops counting a transfer once both accounts are in the budget", async () => {
		const bank = await create("Checking", 900_00, false);
		const savings = await create("Savings", 0, true);
		await transactionWrites.createTransferRecord({
			fromAccountId: bank,
			toAccountId: savings,
			amount: 300_00,
			date: today,
		});
		const before = await view();
		expect(before.toBudget).toBe(600_00);

		await switchTo(savings, "on_budget");
		const after = await view();
		expect(after.toBudget).toBe(900_00);
		expect(after.trackOnlyTransfers).toBe(0);
		expect(after.uncategorizedActivity).toBe(0);
		expect(
			(await accountReads.getBudgetSwitchInfo(savings)).uncategorized,
		).toBe(0);

		await switchTo(savings, "off_budget");
		expect(await view()).toEqual(before);
	});

	it("counts earlier-month transfers as earlier entries", async () => {
		const bank = await create("Checking", 0, false);
		const savings = await create("Savings", 0, true);
		await transactionWrites.createTransferRecord({
			fromAccountId: bank,
			toAccountId: savings,
			amount: 300_00,
			date: `${lastMonth}-10`,
		});
		expect(await accountReads.getBudgetSwitchInfo(savings)).toEqual({
			earlier: 1,
			uncategorized: 0,
		});
	});

	it("keeps planned amounts when the account becomes track only", async () => {
		const bank = await create("Checking", 500_00, false);
		await amounts.setBudgetedAmount(categoryId, month, 200_00);
		const before = await view();

		await switchTo(bank, "off_budget");
		const after = await view();
		expect(after.budgeted).toBe(200_00);
		expect(after.toBudget).toBe(-200_00);

		await switchTo(bank, "on_budget");
		expect(await view()).toEqual(before);
	});

	it("rejects an account that does not exist", async () => {
		const result = await actions.setAccountType({
			id: randomUUID(),
			accountType: "on_budget",
		});
		expect(result).toMatchObject({
			success: false,
			message: "Account not found.",
		});
	});
});
