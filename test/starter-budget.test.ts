import { randomUUID } from "node:crypto";
import { asc, eq, inArray } from "drizzle-orm";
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
let starter: typeof import("@/lib/starter-budget");
let settings: typeof import("@/lib/settings");
let house: typeof import("@/lib/house-spend-categories");
let accountMutations: typeof import("@/lib/account-mutations");

beforeAll(async () => {
	ctx = await createTestDb();
	starter = await import("@/lib/starter-budget");
	settings = await import("@/lib/settings");
	house = await import("@/lib/house-spend-categories");
	accountMutations = await import("@/lib/account-mutations");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	const { accounts, transactions, categories, category_group, app_settings } =
		ctx.schema;
	await ctx.db.delete(transactions).run();
	await ctx.db.delete(accounts).run();
	await ctx.db.delete(categories).run();
	await ctx.db
		.delete(category_group)
		.where(eq(category_group.is_income, false))
		.run();
	await ctx.db.delete(app_settings).run();
});

async function budgetByGroup() {
	const { categories, category_group } = ctx.schema;
	const rows = await ctx.db
		.select({ group: category_group.name, name: categories.name })
		.from(categories)
		.innerJoin(category_group, eq(categories.group_id, category_group.id))
		.where(eq(category_group.is_income, false))
		.orderBy(asc(category_group.sort_order), asc(categories.sort_order))
		.all();
	return rows.reduce<Record<string, string[]>>((byGroup, row) => {
		byGroup[row.group] ??= [];
		byGroup[row.group].push(row.name);
		return byGroup;
	}, {});
}

const PK_BUDGET = {
	Everyday: ["Groceries", "Fast food", "Transport", "Shopping"],
	Bills: ["Rent", "Electricity", "Gas", "Internet & mobile", "Bank charges"],
	Family: ["Family support", "Charity"],
	Savings: ["Emergency fund", "Eid"],
};

const INTL_BUDGET = {
	Everyday: ["Groceries", "Eating out", "Transport", "Shopping"],
	Bills: ["Rent", "Utilities", "Internet & mobile", "Bank charges"],
	Family: ["Family support", "Gifts"],
	Savings: ["Emergency fund", "Holidays"],
};

describe("createStarterBudget", () => {
	it("creates the Pakistani groups and categories", async () => {
		await starter.createStarterBudget("pk");
		expect(await budgetByGroup()).toEqual(PK_BUDGET);
		expect(Object.keys(await budgetByGroup())).toEqual(Object.keys(PK_BUDGET));
	});

	it("creates the international groups and categories", async () => {
		await starter.createStarterBudget("intl");
		expect(await budgetByGroup()).toEqual(INTL_BUDGET);
		expect(Object.keys(await budgetByGroup())).toEqual(
			Object.keys(INTL_BUDGET),
		);
	});

	it("defaults to the Pakistani budget when there is no region", async () => {
		await starter.createStarterBudget(null);
		expect(await budgetByGroup()).toEqual(PK_BUDGET);
	});

	it("counts only household categories as house spend", async () => {
		await starter.createStarterBudget("pk");
		const excluded = await house.getHouseExcludedCategories();
		const names = await ctx.db
			.select({ name: ctx.schema.categories.name })
			.from(ctx.schema.categories)
			.where(inArray(ctx.schema.categories.id, excluded))
			.all();
		expect(names.map((row) => row.name).sort()).toEqual(
			[
				"Bank charges",
				"Charity",
				"Eid",
				"Emergency fund",
				"Family support",
				"Fast food",
				"Shopping",
				"Transport",
			].sort(),
		);
	});

	it("counts the international household categories as house spend", async () => {
		await starter.createStarterBudget("intl");
		const excluded = await house.getHouseExcludedCategories();
		const names = await ctx.db
			.select({ name: ctx.schema.categories.name })
			.from(ctx.schema.categories)
			.where(inArray(ctx.schema.categories.id, excluded))
			.all();
		expect(names.map((row) => row.name).sort()).toEqual(
			[
				"Bank charges",
				"Eating out",
				"Emergency fund",
				"Family support",
				"Gifts",
				"Holidays",
				"Shopping",
				"Transport",
			].sort(),
		);
	});

	it("keeps an existing house spend choice", async () => {
		await house.storeHouseExcludedCategories(["kept"]);
		await starter.createStarterBudget("pk");
		expect(await house.getHouseExcludedCategories()).toEqual(["kept"]);
	});

	it("does nothing when the budget already has categories", async () => {
		const { category_group, categories } = ctx.schema;
		const groupId = randomUUID();
		await ctx.db
			.insert(category_group)
			.values({ id: groupId, name: "Mine", sort_order: 1 })
			.run();
		await ctx.db
			.insert(categories)
			.values({ id: randomUUID(), name: "Hobbies", group_id: groupId })
			.run();

		await starter.createStarterBudget("pk");
		expect(await budgetByGroup()).toEqual({ Mine: ["Hobbies"] });
	});

	it("seeds when only income categories exist", async () => {
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		expect(await starter.createStarterBudget("pk")).toBe(true);
		expect(await budgetByGroup()).toEqual(PK_BUDGET);
	});

	it("reports that nothing was created when an expense category exists", async () => {
		const { category_group, categories } = ctx.schema;
		const groupId = randomUUID();
		await ctx.db
			.insert(category_group)
			.values({ id: groupId, name: "Mine", sort_order: 1 })
			.run();
		await ctx.db
			.insert(categories)
			.values({ id: randomUUID(), name: "Hobbies", group_id: groupId })
			.run();

		expect(await starter.createStarterBudget("pk")).toBe(false);
	});

	it("creates the budget only once", async () => {
		await starter.createStarterBudget("intl");
		await starter.createStarterBudget("intl");
		await starter.createStarterBudget("pk");
		expect(await budgetByGroup()).toEqual(INTL_BUDGET);
	});

	it("reuses an empty group that already has the same name", async () => {
		const { category_group } = ctx.schema;
		await ctx.db
			.insert(category_group)
			.values({ id: randomUUID(), name: "Bills", sort_order: 1 })
			.run();

		await starter.createStarterBudget("pk");
		const groups = await ctx.db
			.select({ name: category_group.name })
			.from(category_group)
			.where(eq(category_group.name, "Bills"))
			.all();
		expect(groups).toHaveLength(1);
		expect((await budgetByGroup()).Bills).toEqual(PK_BUDGET.Bills);
	});
});

describe("onboarding seeding", () => {
	it("seeds the starter budget when an account was added before onboarding", async () => {
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		await settings.storeOnboarding({ region: "pk", currency: "PKR" });
		expect(await budgetByGroup()).toEqual(PK_BUDGET);
	});

	it("seeds the starter budget when onboarding is skipped", async () => {
		await settings.storeOnboarding({ region: null, currency: null });
		expect(await budgetByGroup()).toEqual(PK_BUDGET);
	});

	it("seeds the budget for the chosen region", async () => {
		await settings.storeOnboarding({ region: "intl", currency: "USD" });
		expect(await budgetByGroup()).toEqual(INTL_BUDGET);
	});

	it("leaves an existing budget alone", async () => {
		const { category_group, categories } = ctx.schema;
		const groupId = randomUUID();
		await ctx.db
			.insert(category_group)
			.values({ id: groupId, name: "Mine", sort_order: 1 })
			.run();
		await ctx.db
			.insert(categories)
			.values({ id: randomUUID(), name: "Hobbies", group_id: groupId })
			.run();

		await settings.storeOnboarding({ region: "intl", currency: "USD" });
		expect(await budgetByGroup()).toEqual({ Mine: ["Hobbies"] });
	});
});

describe("income categories", () => {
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

	const incomeNames = async () => {
		const { categories, category_group } = ctx.schema;
		const rows = await ctx.db
			.select({ name: categories.name })
			.from(categories)
			.innerJoin(category_group, eq(categories.group_id, category_group.id))
			.where(eq(category_group.is_income, true))
			.all();
		return rows.map((row) => row.name).sort();
	};

	const incomeGroupCount = async () => {
		const { category_group } = ctx.schema;
		const rows = await ctx.db
			.select({ id: category_group.id })
			.from(category_group)
			.where(eq(category_group.is_income, true))
			.all();
		return rows.length;
	};

	const EXPECTED = ["Other income", "Salary", "Starting Balances"];

	it("adds Salary and Other income to the income group", async () => {
		await starter.createStarterBudget("pk");
		expect(await incomeNames()).toEqual(["Other income", "Salary"]);
	});

	it("adds them when the first account came before the starter", async () => {
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		await starter.createStarterBudget("pk");
		expect(await incomeNames()).toEqual(EXPECTED);
	});

	it("adds them when the starter ran before the first account", async () => {
		await starter.createStarterBudget("pk");
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		expect(await incomeNames()).toEqual(EXPECTED);
		expect(await incomeGroupCount()).toBe(1);
	});

	it("does not add them twice", async () => {
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		await starter.createStarterBudget("pk");
		await starter.createStarterBudget("pk");
		expect(await incomeNames()).toEqual(EXPECTED);
	});

	it("leaves a user's own income category alone", async () => {
		await ctx.db
			.insert(ctx.schema.categories)
			.values({
				id: randomUUID(),
				name: "Income",
				group_id: await incomeGroupId(),
			})
			.run();
		await accountMutations.createAccountRecord({
			name: "Bank",
			startingBalance: 100_00,
			offBudget: false,
		});
		await starter.createStarterBudget("pk");
		expect(await incomeNames()).toEqual(["Income", "Starting Balances"]);
	});
});
