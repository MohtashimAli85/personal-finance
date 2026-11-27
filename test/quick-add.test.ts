import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseQuickAdd } from "@/lib/quick-add/parse";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));
vi.mock("@/lib/quick-add/pick-category", () => ({
	pickCategory: async () => null,
}));

const categories = [
	{ id: "food", name: "Food", isIncome: false },
	{ id: "fast", name: "fast food", isIncome: false },
	{ id: "child", name: "Child 1", isIncome: false },
	{ id: "mom", name: "Mom", isIncome: false },
	{ id: "income", name: "Income", isIncome: true },
];
const accounts = [
	{ id: "main", name: "Mohtashim Ali" },
	{ id: "moms", name: "Mom's Money" },
];
const today = new Date(2026, 10, 26);
const parse = (text: string) =>
	parseQuickAdd(text, { categories, accounts, today });

describe("parseQuickAdd", () => {
	it("reads an amount and a category", () => {
		expect(parse("3000 fast food")).toEqual({
			amount: 300000,
			date: "2026-11-26",
			account: null,
			category: categories[1],
			notes: null,
		});
	});

	it("prefers the longest category name and keeps the rest as notes", () => {
		const result = parse("1200 fast food kfc zinger");
		expect(result.category?.id).toBe("fast");
		expect(result.notes).toBe("kfc zinger");
	});

	it("reads amounts with commas, k, currency and sums", () => {
		expect(parse("rs 1,400 food").amount).toBe(140000);
		expect(parse("1.5k food").amount).toBe(150000);
		expect(parse("food 3000/-").amount).toBe(300000);
		expect(parse("food 2*450").amount).toBe(90000);
		expect(parse("food 1500+200").amount).toBe(170000);
	});

	it("reads relative and day-first dates", () => {
		expect(parse("3000 fast food yesterday").date).toBe("2026-11-25");
		expect(parse("12/11 3000 food").date).toBe("2026-11-12");
		expect(parse("12/11 3000 food").amount).toBe(300000);
		expect(parse("500 food on 3 nov").date).toBe("2026-11-03");
	});

	it("matches a category name that contains a number", () => {
		const result = parse("child 1 500");
		expect(result.category?.id).toBe("child");
		expect(result.amount).toBe(50000);
	});

	it("matches an account only by its full name", () => {
		expect(parse("500 mom").account).toBeNull();
		expect(parse("500 mom").category?.id).toBe("mom");
		const fromAccount = parse("500 food from moms money");
		expect(fromAccount.account?.id).toBe("moms");
		expect(fromAccount.category?.id).toBe("food");
		expect(fromAccount.notes).toBeNull();
	});

	it("leaves the amount empty when there is none", () => {
		expect(parse("fast food").amount).toBeNull();
		expect(parse("0 fast food").amount).toBeNull();
	});
});

describe("quickAddTransaction", () => {
	let ctx: Awaited<ReturnType<typeof createTestDb>>;
	let actions: typeof import("@/app/actions/transaction/mutations");
	let accountId: string;
	let fastFoodId: string;
	let salaryId: string;

	beforeAll(async () => {
		ctx = await createTestDb();
		actions = await import("@/app/actions/transaction/mutations");
		const groupId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: "Daily" })
			.run();
		fastFoodId = randomUUID();
		await ctx.db
			.insert(ctx.schema.categories)
			.values({ id: fastFoodId, name: "fast food", group_id: groupId })
			.run();
		const incomeGroup = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.is_income, true))
			.get();
		salaryId = randomUUID();
		await ctx.db
			.insert(ctx.schema.categories)
			.values({ id: salaryId, name: "Salary", group_id: incomeGroup?.id })
			.run();
		accountId = ctx.makeAccount({ name: "Wallet" });
	});

	beforeEach(async () => {
		await ctx.db.delete(ctx.schema.transactions).run();
	});

	const rows = async () =>
		await ctx.db.select().from(ctx.schema.transactions).all();

	it("adds a payment from an exact instruction", async () => {
		const result = await actions.quickAddTransaction("3000 fast food");
		expect(result.success).toBe(true);
		expect(result.payload).toMatchObject({
			amount: 300000,
			deposit: false,
			category: "fast food",
			account: "Wallet",
		});
		expect(await rows()).toMatchObject([
			{
				account_id: accountId,
				category_id: fastFoodId,
				payment: 300000,
				deposit: null,
				notes: null,
			},
		]);
	});

	it("books an income category as a deposit", async () => {
		await actions.quickAddTransaction("250000 salary");
		expect(await rows()).toMatchObject([
			{ category_id: salaryId, deposit: 25000000, payment: null },
		]);
	});

	it("explains what is missing without adding anything", async () => {
		const noAmount = await actions.quickAddTransaction("fast food");
		expect(noAmount.success).toBe(false);
		expect(noAmount.message).toMatch(/amount/);

		const noCategory = await actions.quickAddTransaction("3000 pizza");
		expect(noCategory.success).toBe(false);
		expect(noCategory.message).toMatch(/category/);
		expect(await rows()).toHaveLength(0);
	});
});
