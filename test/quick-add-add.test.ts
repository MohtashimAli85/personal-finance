import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let add: typeof import("@/lib/quick-add/add");
let aliases: typeof import("@/lib/quick-add/aliases");
let starter: typeof import("@/lib/starter-budget");

const noAi = async () => null;

beforeAll(async () => {
	ctx = await createTestDb();
	add = await import("@/lib/quick-add/add");
	aliases = await import("@/lib/quick-add/aliases");
	starter = await import("@/lib/starter-budget");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	const { accounts, categories, category_group, transactions, app_settings } =
		ctx.schema;
	await ctx.db.delete(transactions).run();
	await ctx.db.delete(app_settings).run();
	await ctx.db.delete(accounts).run();
	await ctx.db.delete(categories).run();
	await ctx.db
		.delete(category_group)
		.where(eq(category_group.is_income, false))
		.run();
	ctx.makeAccount({ name: "Cash" });
});

describe("addTransactionFromText", () => {
	it("files a starter category word without AI", async () => {
		await starter.createStarterBudget("pk");
		for (const text of ["3000 groceries", "3000 Groceries", "3000 grocery"]) {
			const result = await add.addTransactionFromText(text, {
				pickCategory: noAi,
			});
			expect(result.category).toBe("Groceries");
		}
	});

	it("says which category is missing when there is no AI", async () => {
		const { category_group, categories } = ctx.schema;
		const groupId = randomUUID();
		await ctx.db
			.insert(category_group)
			.values({ id: groupId, name: "Hobbies", sort_order: 1 })
			.run();
		await ctx.db
			.insert(categories)
			.values({ id: randomUUID(), name: "Games", group_id: groupId })
			.run();

		await expect(
			add.addTransactionFromText("3000 groceries", { pickCategory: noAi }),
		).rejects.toThrow(
			'No "Groceries" category. Add it in Budget, or turn on AI in Settings.',
		);
	});
});

describe("word aliases", () => {
	const categoryIdNamed = async (name: string) =>
		(
			await ctx.db
				.select({ id: ctx.schema.categories.id })
				.from(ctx.schema.categories)
				.where(eq(ctx.schema.categories.name, name))
				.get()
		)?.id;

	it("matches built-in Pakistani words to starter categories without AI", async () => {
		await starter.createStarterBudget("pk");
		const ai = vi.fn(noAi);
		const cases: [string, string][] = [
			["500 careem", "Transport"],
			["3000 kiryana", "Groceries"],
			["2000 jazzcash", "Internet & mobile"],
			["1000 zakat", "Charity"],
			["500 kfc", "Fast food"],
		];
		for (const [text, category] of cases) {
			const [draft] = await add.draftQuickAdd(text, { pickCategory: ai });
			expect(draft?.categoryName).toBe(category);
		}
		expect(ai).not.toHaveBeenCalled();
	});

	it("skips a built-in word when its category does not exist", async () => {
		const [draft] = await add.draftQuickAdd("500 careem", {
			pickCategory: noAi,
		});
		expect(draft?.categoryId).toBeNull();
	});

	it("learns a picked word and matches it next time without AI", async () => {
		await starter.createStarterBudget("pk");
		const shopping = await categoryIdNamed("Shopping");
		const [first] = await add.draftQuickAdd("500 zoom", { pickCategory: noAi });
		expect(first?.categoryId).toBeNull();

		await add.saveQuickAddEntries([
			{ text: "500 zoom", categoryId: shopping ?? null, learn: true },
		]);

		const ai = vi.fn(noAi);
		const [next] = await add.draftQuickAdd("900 zoom", { pickCategory: ai });
		expect(next?.categoryId).toBe(shopping);
		expect(ai).not.toHaveBeenCalled();
	});

	it("normalises a learned word to match its plural and case", async () => {
		await starter.createStarterBudget("pk");
		const shopping = await categoryIdNamed("Shopping");
		await add.saveQuickAddEntries([
			{ text: "500 Zooms", categoryId: shopping ?? null, learn: true },
		]);
		const [next] = await add.draftQuickAdd("900 zoom", { pickCategory: noAi });
		expect(next?.categoryId).toBe(shopping);
	});

	it.each([
		["Dress", "Shopping", ["500 dress", "500 dresses"]],
		["Class", "Shopping", ["500 class", "500 classes"]],
		["Business", "Shopping", ["500 business", "500 businesses"]],
		["Bills", "Rent", ["500 bill", "500 bills"]],
	])("learns %s and matches both its singular and plural", async (word, categoryName, texts) => {
		await starter.createStarterBudget("pk");
		const categoryId = (await categoryIdNamed(categoryName)) ?? null;
		await add.saveQuickAddEntries([
			{ text: `500 ${word}`, categoryId, learn: true },
		]);
		for (const text of texts) {
			const [draft] = await add.draftQuickAdd(text, { pickCategory: noAi });
			expect(draft?.categoryId).toBe(categoryId);
		}
	});

	it("stores a learned word lowercased and trimmed", async () => {
		await starter.createStarterBudget("pk");
		const shopping = (await categoryIdNamed("Shopping")) ?? null;
		await add.saveQuickAddEntries([
			{ text: "500 Zooms Plus", categoryId: shopping, learn: true },
		]);
		expect(await aliases.learnedAliases()).toEqual({
			"zooms plus": shopping,
		});
		expect(aliases.normalizeAliasWord("  Dress ")).toBe("dress");
	});

	it("falls back to the built-in word when a learned word points to a hidden category", () => {
		const resolved = aliases.resolveAliases(
			[{ id: "transport", name: "Transport" }],
			{ petrol: "hidden-category" },
		);
		expect(resolved).toContainEqual({
			name: "petrol",
			categoryId: "transport",
		});
	});

	it("lets a learned word override a built-in one", async () => {
		await starter.createStarterBudget("pk");
		const shopping = await categoryIdNamed("Shopping");
		await add.saveQuickAddEntries([
			{ text: "500 careem", categoryId: shopping ?? null, learn: true },
		]);
		const [draft] = await add.draftQuickAdd("900 careem", {
			pickCategory: noAi,
		});
		expect(draft?.categoryId).toBe(shopping);
	});

	it("ignores a learned word whose category was deleted", async () => {
		await starter.createStarterBudget("pk");
		const shopping = await categoryIdNamed("Shopping");
		await add.saveQuickAddEntries([
			{ text: "500 zoom", categoryId: shopping ?? null, learn: true },
		]);
		await ctx.db
			.delete(ctx.schema.categories)
			.where(eq(ctx.schema.categories.id, shopping ?? ""))
			.run();

		const [draft] = await add.draftQuickAdd("900 zoom", { pickCategory: noAi });
		expect(draft?.categoryId).toBeNull();
		expect(await aliases.learnedAliases()).toEqual({});
	});

	it("does not learn a line the user did not pick", async () => {
		await starter.createStarterBudget("pk");
		const shopping = await categoryIdNamed("Shopping");
		await add.saveQuickAddEntries([
			{ text: "500 zoom", categoryId: shopping ?? null, learn: false },
		]);
		expect(await aliases.learnedAliases()).toEqual({});
	});
});

describe("income lines", () => {
	const incomeGroupId = async () => {
		const { category_group } = ctx.schema;
		const existing = await ctx.db
			.select({ id: category_group.id })
			.from(category_group)
			.where(eq(category_group.is_income, true))
			.get();
		if (existing) return existing.id;
		const id = randomUUID();
		await ctx.db
			.insert(category_group)
			.values({ id, name: "Income", is_income: true, sort_order: 9999 })
			.run();
		return id;
	};

	it("files salary, bonus and refund under their income categories", async () => {
		await starter.createStarterBudget("pk");
		expect(
			await add.addTransactionFromText("120000 salary", { pickCategory: noAi }),
		).toMatchObject({ category: "Salary", deposit: true, amount: 12_000_000 });
		expect(
			await add.addTransactionFromText("50000 bonus", { pickCategory: noAi }),
		).toMatchObject({ category: "Other income", deposit: true });
		expect(
			await add.addTransactionFromText("2000 refund", { pickCategory: noAi }),
		).toMatchObject({
			category: "Other income",
			deposit: true,
			amount: 200_000,
		});
	});

	it("creates Salary when the only income category is Starting Balances", async () => {
		const { createAccountRecord } = await import("@/lib/account-mutations");
		await createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		expect(
			await add.addTransactionFromText("120000 salary", { pickCategory: noAi }),
		).toMatchObject({ category: "Salary", deposit: true });
	});

	it("never picks Starting Balances by name, alias or AI", async () => {
		const { createAccountRecord } = await import("@/lib/account-mutations");
		await createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		const startingId = (
			await ctx.db
				.select({ id: ctx.schema.categories.id })
				.from(ctx.schema.categories)
				.where(eq(ctx.schema.categories.name, "Starting Balances"))
				.get()
		)?.id;
		await aliases.learnAliases([
			{ word: "opening", categoryId: startingId ?? "" },
		]);
		const drafts = await add.draftQuickAdd(
			"500 starting balances\n500 opening\n500 mystery",
			{ pickCategory: async () => "Starting Balances" },
		);
		expect(drafts.map((draft) => draft.categoryId)).toEqual([null, null, null]);
	});

	it("uses a single income category the user already has", async () => {
		await ctx.db
			.insert(ctx.schema.categories)
			.values({
				id: randomUUID(),
				name: "Income",
				group_id: await incomeGroupId(),
			})
			.run();
		expect(
			await add.addTransactionFromText("120000 salary", { pickCategory: noAi }),
		).toMatchObject({ category: "Income", deposit: true });
		expect(
			await add.addTransactionFromText("50000 bonus", { pickCategory: noAi }),
		).toMatchObject({ category: "Income", deposit: true });
	});

	it("keeps pay lines on expense categories", async () => {
		await starter.createStarterBudget("pk");
		expect(
			await add.addTransactionFromText("pay rent 30000", {
				pickCategory: noAi,
			}),
		).toMatchObject({ category: "Rent", deposit: false, amount: 3_000_000 });
		expect(
			await add.addTransactionFromText("pay gas bill 3000", {
				pickCategory: noAi,
			}),
		).toMatchObject({ category: "Gas", deposit: false });
	});

	it("counts a salary in the period's income", async () => {
		await starter.createStarterBudget("pk");
		await add.addTransactionFromText("120000 salary", { pickCategory: noAi });
		const { getSummary } = await import("@/lib/summary");
		const { toDateKey } = await import("@/lib/date");
		const today = new Date();
		const tomorrow = new Date(today.getTime() + 86_400_000);
		expect(await getSummary(toDateKey(today), toDateKey(tomorrow))).toEqual({
			income: 12_000_000,
			expense: 0,
		});
	});
});
