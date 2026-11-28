import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseQuickAdd } from "@/lib/quick-add/parse";
import { splitQuickAddEntries } from "@/lib/quick-add/split";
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

describe("splitQuickAddEntries", () => {
	it("splits the three-entry example", () => {
		expect(
			splitQuickAddEntries("250 groceries, 400 uber, 1200 dining"),
		).toEqual(["250 groceries", "400 uber", "1200 dining"]);
	});

	it("splits newline-separated entries", () => {
		expect(
			splitQuickAddEntries("250 groceries\n400 uber\n1200 dining"),
		).toEqual(["250 groceries", "400 uber", "1200 dining"]);
	});

	it("splits semicolon-separated entries", () => {
		expect(
			splitQuickAddEntries("250 groceries; 400 uber; 1200 dining"),
		).toEqual(["250 groceries", "400 uber", "1200 dining"]);
	});

	it("splits mixed separators", () => {
		expect(
			splitQuickAddEntries("250 groceries, 400 uber\n1200 dining; 90 coffee"),
		).toEqual(["250 groceries", "400 uber", "1200 dining", "90 coffee"]);
	});

	it("splits on and when the next chunk starts with an amount", () => {
		expect(splitQuickAddEntries("250 groceries and 400 uber")).toEqual([
			"250 groceries",
			"400 uber",
		]);
	});

	it("keeps thousands separators inside an entry", () => {
		expect(splitQuickAddEntries("1,400 rent")).toEqual(["1,400 rent"]);
	});

	it("keeps expressions inside an entry", () => {
		expect(splitQuickAddEntries("2*450 lunch")).toEqual(["2*450 lunch"]);
		expect(splitQuickAddEntries("1500+200 fuel")).toEqual(["1500+200 fuel"]);
	});

	it("keeps dates with slashes inside an entry", () => {
		expect(splitQuickAddEntries("12/11 3000 food")).toEqual([
			"12/11 3000 food",
		]);
	});

	it("does not split notes containing commas not followed by an amount", () => {
		expect(splitQuickAddEntries("250 groceries, apples, bananas")).toEqual([
			"250 groceries, apples, bananas",
		]);
	});

	it("keeps a single entry unchanged", () => {
		expect(splitQuickAddEntries("3000 fast food")).toEqual(["3000 fast food"]);
	});

	it("drops empty and whitespace-only input", () => {
		expect(splitQuickAddEntries("")).toEqual([]);
		expect(splitQuickAddEntries("   \n ;  ")).toEqual([]);
	});

	it("caps entries at 20", () => {
		const text = Array.from({ length: 21 }, (_, i) => `${i + 1} food`).join(
			", ",
		);
		expect(() => splitQuickAddEntries(text)).toThrow(/20/);
	});
});

describe("quickAddTransaction", () => {
	let ctx: Awaited<ReturnType<typeof createTestDb>>;
	let actions: typeof import("@/app/actions/transaction/mutations");
	let accountId: string;
	let fastFoodId: string;
	let salaryId: string;
	let groceriesId: string;
	let diningId: string;

	beforeAll(async () => {
		ctx = await createTestDb();
		actions = await import("@/app/actions/transaction/mutations");
		const groupId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: "Daily" })
			.run();
		fastFoodId = randomUUID();
		groceriesId = randomUUID();
		diningId = randomUUID();
		await ctx.db
			.insert(ctx.schema.categories)
			.values([
				{ id: fastFoodId, name: "fast food", group_id: groupId },
				{ id: groceriesId, name: "groceries", group_id: groupId },
				{ id: diningId, name: "dining", group_id: groupId },
			])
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
		const payload = result.payload as unknown as {
			added: { amount: number; deposit: boolean; category: string }[];
			failed: unknown[];
		};
		expect(payload.failed).toHaveLength(0);
		expect(payload.added).toMatchObject([
			{
				amount: 300000,
				deposit: false,
				category: "fast food",
				account: "Wallet",
			},
		]);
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

	it("reports a missing amount without adding anything", async () => {
		const result = await actions.quickAddTransaction("fast food");
		expect(result.success).toBe(true);
		const payload = result.payload as unknown as {
			added: unknown[];
			failed: { text: string; message: string }[];
		};
		expect(payload.added).toHaveLength(0);
		expect(payload.failed[0]?.message).toMatch(/amount/);
		expect(await rows()).toHaveLength(0);
	});

	it("reports an unknown category without adding anything", async () => {
		const result = await actions.quickAddTransaction("3000 pizza");
		expect(result.success).toBe(true);
		const payload = result.payload as unknown as {
			added: unknown[];
			failed: { text: string; message: string }[];
		};
		expect(payload.added).toHaveLength(0);
		expect(payload.failed[0]?.message).toMatch(/category/);
		expect(await rows()).toHaveLength(0);
	});

	it("adds three entries in one message", async () => {
		const result = await actions.quickAddTransaction(
			"250 groceries, 400 fast food, 1200 dining",
		);
		expect(result.success).toBe(true);
		const payload = result.payload as unknown as {
			added: { amount: number; category: string; id: string }[];
			failed: unknown[];
		};
		expect(payload.failed).toHaveLength(0);
		expect(payload.added).toHaveLength(3);
		expect(
			payload.added.map((entry) => [entry.amount, entry.category]),
		).toEqual([
			[25000, "groceries"],
			[40000, "fast food"],
			[120000, "dining"],
		]);
		const dbRows = await rows();
		expect(dbRows).toHaveLength(3);
		expect(
			dbRows.map((row) => row.payment).sort((a, b) => (a ?? 0) - (b ?? 0)),
		).toEqual([25000, 40000, 120000]);
	});

	it("adds good entries and reports a bad one", async () => {
		const result = await actions.quickAddTransaction(
			"250 groceries, pizza, 1200 dining",
		);
		expect(result.success).toBe(true);
		const payload = result.payload as unknown as {
			added: { amount: number; category: string }[];
			failed: { text: string; message: string }[];
		};
		expect(payload.added.map((entry) => entry.category)).toEqual([
			"groceries",
			"dining",
		]);
		expect(payload.failed).toHaveLength(1);
		expect(payload.failed[0]?.text).toBe("pizza");
		expect(payload.failed[0]?.message).toMatch(/amount/);
		expect(await rows()).toHaveLength(2);
	});

	it("rejects more than 20 entries", async () => {
		const text = Array.from(
			{ length: 21 },
			(_, i) => `${i + 1} groceries`,
		).join(", ");
		const result = await actions.quickAddTransaction(text);
		expect(result.success).toBe(false);
		expect(result.message).toMatch(/20/);
		expect(await rows()).toHaveLength(0);
	});

	it("undo removes only its own rows", async () => {
		const result = await actions.quickAddTransaction(
			"250 groceries, 400 fast food, 1200 dining",
		);
		const payload = (
			result as unknown as {
				payload: { added: { id: string }[] };
			}
		).payload;
		const [first, second, third] = payload.added;

		await actions.bulkDeleteTransactions([second.id]);
		const afterFirstUndo = await rows();
		expect(afterFirstUndo).toHaveLength(2);
		expect(afterFirstUndo.map((row) => row.id).sort()).toEqual(
			[first.id, third.id].sort(),
		);

		await actions.bulkDeleteTransactions([first.id, third.id]);
		expect(await rows()).toHaveLength(0);
	});
});
