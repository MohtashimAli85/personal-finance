import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BUILT_IN_ALIASES } from "@/lib/quick-add/built-in-aliases";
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
			aliasWord: null,
			notes: null,
		});
	});

	it("prefers the longest category name and keeps the rest as notes", () => {
		const result = parse("1200 fast food kfc zinger");
		expect(result.category?.id).toBe("fast");
		expect(result.notes).toBe("Kfc zinger");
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

	it("reads the marked amount, otherwise the last number on the line", () => {
		expect(parse("2 kg atta 1200").amount).toBe(120000);
		expect(parse("2 kg atta 1200").notes).toBe("2 kg atta");
		expect(parse("Rs 500 for 2 kg atta 1200").amount).toBe(50000);
		expect(parse("Rs 3,000 doodh").amount).toBe(300000);
		expect(parse("groceries 3000").amount).toBe(300000);
		expect(parse("1.5k petrol").amount).toBe(150000);
		expect(parse("dinner with ali and 3 friends 2000").amount).toBe(200000);
	});

	it("leaves the amount empty when there is none", () => {
		expect(parse("fast food").amount).toBeNull();
		expect(parse("0 fast food").amount).toBeNull();
	});
});

describe("name matching", () => {
	const bankAccounts = [{ id: "bank", name: "Bank" }];

	it("prefers a category over an account that shares its first word", () => {
		const result = parseQuickAdd("250 bank charges", {
			categories: [{ id: "charges", name: "Bank charges", isIncome: false }],
			accounts: bankAccounts,
			today,
		});
		expect(result.category?.id).toBe("charges");
		expect(result.account).toBeNull();
		expect(result.amount).toBe(25000);
		expect(result.notes).toBeNull();
	});

	it("still matches the account on its own", () => {
		const result = parseQuickAdd("250 bank", {
			categories: [{ id: "charges", name: "Bank charges", isIncome: false }],
			accounts: bankAccounts,
			today,
		});
		expect(result.account?.id).toBe("bank");
		expect(result.category).toBeNull();
	});

	it("takes the longest alias over a shorter category word", () => {
		const result = parseQuickAdd("3000 sui gas", {
			categories: [{ id: "gas", name: "Gas", isIncome: false }],
			accounts,
			aliases: [{ name: "sui gas", categoryId: "gas" }],
			today,
		});
		expect(result.category?.id).toBe("gas");
		expect(result.aliasWord).toBe("sui gas");
		expect(result.notes).toBe("Sui gas");
	});

	it("ignores an alias whose category is not listed", () => {
		const result = parseQuickAdd("3000 sui gas", {
			categories: [{ id: "gas", name: "Gas", isIncome: false }],
			accounts,
			aliases: [{ name: "sui gas", categoryId: "hidden" }],
			today,
		});
		expect(result.category?.id).toBe("gas");
		expect(result.aliasWord).toBeNull();
		expect(result.notes).toBe("Sui");
	});
});

describe("WhatsApp-style lines", () => {
	const shop = [
		{ id: "groceries", name: "Groceries", isIncome: false },
		{ id: "transport", name: "Transport", isIncome: false },
	];
	const parseShop = (text: string, aliases = []) =>
		parseQuickAdd(text, { categories: shop, accounts, aliases, today });

	it.each([
		"Rs 3000 groceries",
		"Rs3000 groceries",
		"3,000 groceries",
		"3000 groceries",
		"groceries 3000",
		"3000 - groceries",
		"3000: groceries",
		"- 3000 groceries",
		"• 3000 groceries",
	])("reads %s as 3000 for groceries", (text) => {
		const result = parseShop(text);
		expect(result.amount).toBe(300000);
		expect(result.category?.id).toBe("groceries");
		expect(result.notes).toBeNull();
	});

	it("reads k as thousands", () => {
		expect(parseShop("3k groceries").amount).toBe(300000);
		expect(parseShop("1.5k transport").amount).toBe(150000);
	});

	it("keeps the k or Rs amount token out of the notes", () => {
		expect(parseShop("3k petrol").notes).toBe("Petrol");
		expect(parseShop("Rs 3k petrol").notes).toBe("Petrol");
		expect(parseShop("petrol 3k").notes).toBe("Petrol");
		expect(parseShop("3 k petrol").amount).toBe(300000);
		expect(parseShop("3 k petrol").notes).toBe("Petrol");
		expect(parseShop("2 kg atta 3k").notes).toBe("2 kg atta");
	});

	it("reads kal as yesterday", () => {
		const result = parseShop("3000 groceries kal");
		expect(result.date).toBe("2026-11-25");
		expect(result.notes).toBeNull();
	});

	it("reads a weekday name as the last such day", () => {
		expect(parseShop("3000 groceries monday").date).toBe("2026-11-23");
	});
});

describe("word aliases", () => {
	const shop = [
		{ id: "groceries", name: "Groceries", isIncome: false },
		{ id: "transport", name: "Transport", isIncome: false },
	];
	const parseShop = (
		text: string,
		aliases: { name: string; categoryId: string }[],
	) => parseQuickAdd(text, { categories: shop, accounts, aliases, today });

	it("matches a word alias when no category is named", () => {
		const result = parseShop("1.5k petrol", [
			{ name: "petrol", categoryId: "transport" },
		]);
		expect(result.category?.id).toBe("transport");
		expect(result.amount).toBe(150000);
		expect(result.notes).toBe("Petrol");
	});

	it("prefers a category name over an alias", () => {
		const result = parseShop("500 groceries", [
			{ name: "groceries", categoryId: "transport" },
		]);
		expect(result.category?.id).toBe("groceries");
	});

	it("drops the notes when the word is the category name in another case", () => {
		expect(parseShop("3000 GROCERIES", []).notes).toBeNull();
	});

	it("drops the notes when the word is the category name in another case", () => {
		expect(parseShop("3000 GROCERIES", []).notes).toBeNull();
	});

	it("ignores an alias whose category is gone", () => {
		const result = parseShop("500 petrol", [
			{ name: "petrol", categoryId: "deleted" },
		]);
		expect(result.category).toBeNull();
		expect(result.notes).toBe("Petrol");
	});
});

describe("matching the starter categories", () => {
	const starter = [
		{ id: "groceries", name: "Groceries", isIncome: false },
		{ id: "fast", name: "Fast food", isIncome: false },
	];
	const matchOf = (text: string) =>
		parseQuickAdd(text, { categories: starter, accounts, today }).category?.id;

	it.each([
		"3000 groceries",
		"3000 Groceries",
		"3000 grocery",
		"3000 GROCERY",
	])("matches %s to Groceries", (text) => {
		expect(matchOf(text)).toBe("groceries");
	});

	it.each([
		"500 fast food",
		"500 Fast Food",
		"500 fast foods",
	])("matches %s to Fast food", (text) => {
		expect(matchOf(text)).toBe("fast");
	});
});

describe("built-in Pakistani word aliases", () => {
	const categories = Object.keys(BUILT_IN_ALIASES).map((name) => ({
		id: name,
		name,
		isIncome: false,
	}));
	const aliases = Object.entries(BUILT_IN_ALIASES).flatMap(([name, words]) =>
		words.map((word) => ({ name: word, categoryId: name })),
	);
	const categoryOf = (text: string) =>
		parseQuickAdd(text, { categories, accounts, aliases, today }).category?.id;

	it.each([
		["chai", "Fast food"],
		["nashta", "Fast food"],
		["karahi", "Fast food"],
		["doodh", "Groceries"],
		["anday", "Groceries"],
		["rickshaw", "Transport"],
		["indrive", "Transport"],
		["balance", "Internet & mobile"],
		["bijli", "Electricity"],
		["khairat", "Charity"],
	])("matches %s to %s", (word, name) => {
		expect(categoryOf(`300 ${word}`)).toBe(name);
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

	it("ignores blank lines", () => {
		expect(
			splitQuickAddEntries("\n3000 groceries\n\n\n500 petrol\n\n"),
		).toEqual(["3000 groceries", "500 petrol"]);
	});

	it("keeps bullet prefixes on each line", () => {
		expect(splitQuickAddEntries("- 3000 groceries\n• 500 fast food")).toEqual([
			"- 3000 groceries",
			"• 500 fast food",
		]);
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

	it("keeps an and inside an entry when the left side has no amount", () => {
		expect(splitQuickAddEntries("dinner with ali and 3 friends 2000")).toEqual([
			"dinner with ali and 3 friends 2000",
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

describe("quick add preview and save", () => {
	let ctx: Awaited<ReturnType<typeof createTestDb>>;
	let actions: typeof import("@/app/actions/transaction/mutations");
	let accountId: string;
	let fastFoodId: string;
	let salaryId: string;
	let groceriesId: string;
	let diningId: string;
	let transportId: string;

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
		transportId = randomUUID();
		await ctx.db
			.insert(ctx.schema.categories)
			.values([
				{ id: fastFoodId, name: "fast food", group_id: groupId },
				{ id: groceriesId, name: "groceries", group_id: groupId },
				{ id: diningId, name: "dining", group_id: groupId },
				{ id: transportId, name: "Transport", group_id: groupId },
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
		await ctx.db.delete(ctx.schema.app_settings).run();
	});

	const rows = async () =>
		await ctx.db.select().from(ctx.schema.transactions).all();

	type Draft = {
		text: string;
		amount: number | null;
		categoryId: string | null;
		categoryName: string | null;
		error: string | null;
	};

	const previewOf = async (text: string) => {
		const result = await actions.previewQuickAdd(text);
		expect(result.success).toBe(true);
		return (result.payload as unknown as { drafts: Draft[] }).drafts;
	};

	const saveOf = async (
		entries: {
			text: string;
			categoryId: string | null;
			learn: boolean;
			accountId?: string;
			amount?: number;
		}[],
	) => {
		const result = await actions.saveQuickAdd({ entries });
		return result.payload as unknown as {
			added: { id: string; amount: number; category: string }[];
			failed: { text: string; message: string }[];
		};
	};

	it("previews a line without saving it", async () => {
		const [draft] = await previewOf("3000 fast food");
		expect(draft).toMatchObject({
			amount: 300000,
			categoryId: fastFoodId,
			categoryName: "fast food",
			error: null,
		});
		expect(await rows()).toHaveLength(0);
	});

	it("previews the account a line will post to", async () => {
		const [draft] = await previewOf("3000 fast food");
		expect(draft).toMatchObject({ accountId, accountName: "Wallet" });
	});

	it("previews the last number on the line as the amount", async () => {
		const [draft] = await previewOf("2 kg atta 1200");
		expect(draft?.amount).toBe(120000);
	});

	it("saves the amount and account edited in review", async () => {
		const savings = ctx.makeAccount({ name: "Savings" });
		await saveOf([
			{
				text: "2 kg atta 1200",
				categoryId: groceriesId,
				accountId: savings,
				amount: 150000,
				learn: false,
			},
		]);
		expect(await rows()).toMatchObject([
			{ account_id: savings, category_id: groceriesId, payment: 150000 },
		]);
	});

	it("saves the lines that were previewed", async () => {
		const payload = await saveOf([
			{ text: "3000 fast food", categoryId: fastFoodId, learn: false },
		]);
		expect(payload.failed).toHaveLength(0);
		expect(payload.added).toMatchObject([
			{ amount: 300000, category: "fast food" },
		]);
		expect(await rows()).toMatchObject([
			{
				account_id: accountId,
				category_id: fastFoodId,
				payment: 300000,
				deposit: null,
			},
		]);
	});

	it("books an income category as a deposit", async () => {
		await saveOf([
			{ text: "250000 salary", categoryId: salaryId, learn: false },
		]);
		expect(await rows()).toMatchObject([
			{ category_id: salaryId, deposit: 25000000, payment: null },
		]);
	});

	it("flags a line with no amount and refuses to save it", async () => {
		const [draft] = await previewOf("fast food");
		expect(draft?.error).toMatch(/amount/);
		const payload = await saveOf([
			{ text: "fast food", categoryId: fastFoodId, learn: false },
		]);
		expect(payload.added).toHaveLength(0);
		expect(payload.failed[0]?.message).toMatch(/amount/);
		expect(await rows()).toHaveLength(0);
	});

	it("leaves an unmatched line without an error for the picker", async () => {
		const [draft] = await previewOf("3000 zxq");
		expect(draft).toMatchObject({ categoryId: null, error: null });
	});

	it("previews every line and saves only the matched ones", async () => {
		const drafts = await previewOf("250 groceries, zxq, 1200 dining");
		expect(drafts.map((draft) => draft.categoryId)).toEqual([
			groceriesId,
			null,
			diningId,
		]);
		const payload = await saveOf(
			drafts
				.filter((draft) => draft.categoryId)
				.map((draft) => ({
					text: draft.text,
					categoryId: draft.categoryId,
					learn: false,
				})),
		);
		expect(payload.added.map((entry) => entry.category)).toEqual([
			"groceries",
			"dining",
		]);
		expect(await rows()).toHaveLength(2);
	});

	it("rejects more than 20 lines", async () => {
		const text = Array.from(
			{ length: 21 },
			(_, i) => `${i + 1} groceries`,
		).join(", ");
		const result = await actions.previewQuickAdd(text);
		expect(result.success).toBe(false);
		expect(result.message).toMatch(/20/);
		expect(await rows()).toHaveLength(0);
	});

	it("learns a picked category for the leftover word", async () => {
		const [draft] = await previewOf("500 zoom");
		expect(draft?.categoryId).toBeNull();
		await saveOf([{ text: "500 zoom", categoryId: transportId, learn: true }]);
		const [next] = await previewOf("700 zoom");
		expect(next).toMatchObject({
			categoryId: transportId,
			categoryName: "Transport",
		});
	});

	it("learns a built-in word the user moves to another category", async () => {
		const [draft] = await previewOf("500 petrol");
		expect(draft?.categoryName).toBe("Transport");
		await saveOf([{ text: "500 petrol", categoryId: diningId, learn: true }]);
		const [next] = await previewOf("700 petrol");
		expect(next?.categoryId).toBe(diningId);
	});

	it("does not learn a category that was not picked", async () => {
		await saveOf([{ text: "600 zxq", categoryId: diningId, learn: false }]);
		const [draft] = await previewOf("700 zxq");
		expect(draft?.categoryId).toBeNull();
	});

	it("undo removes only its own rows", async () => {
		const payload = await saveOf([
			{ text: "250 groceries", categoryId: groceriesId, learn: false },
			{ text: "400 fast food", categoryId: fastFoodId, learn: false },
			{ text: "1200 dining", categoryId: diningId, learn: false },
		]);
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
