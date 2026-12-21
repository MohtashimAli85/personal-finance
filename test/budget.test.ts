import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let budget: typeof import("@/lib/budget");
let mutations: typeof import("@/lib/budget-mutations");
let structure: typeof import("@/lib/budget-structure");
let actions: typeof import("@/app/actions/budget/mutations");
let incomeCategoryId: string;
let account: string;

beforeAll(async () => {
	ctx = await createTestDb();
	budget = await import("@/lib/budget");
	mutations = await import("@/lib/budget-mutations");
	structure = await import("@/lib/budget-structure");
	actions = await import("@/app/actions/budget/mutations");
	const incomeGroup = await ctx.db
		.select()
		.from(ctx.schema.category_group)
		.where(eq(ctx.schema.category_group.is_income, true))
		.get();
	incomeCategoryId = randomUUID();
	await ctx.db
		.insert(ctx.schema.categories)
		.values({
			id: incomeCategoryId,
			name: "Salary Test",
			group_id: incomeGroup?.id,
		})
		.run();
});

beforeEach(async () => {
	const { db, schema } = ctx;
	await db.delete(schema.goals).run();
	await db.delete(schema.transactions).run();
	await db.delete(schema.monthly_budgets).run();
	await db.delete(schema.budget_months).run();
	await db.delete(schema.accounts).run();
	await db.update(schema.categories).set({ recurring_amount: null }).run();
	account = await seedAccount("Checking", "on_budget");
});

async function seedAccount(name: string, type: "on_budget" | "off_budget") {
	const id = randomUUID();
	await ctx.db
		.insert(ctx.schema.accounts)
		.values({ id, name: `${name} ${id}`, account_type: type })
		.run();
	return id;
}

async function seedCategory(hidden = false) {
	const groupId = randomUUID();
	const categoryId = randomUUID();
	await ctx.db
		.insert(ctx.schema.category_group)
		.values({ id: groupId, name: `Group ${groupId}` })
		.run();
	await ctx.db
		.insert(ctx.schema.categories)
		.values({
			id: categoryId,
			name: `Category ${categoryId}`,
			group_id: groupId,
			hidden,
		})
		.run();
	return categoryId;
}

async function tx(
	categoryId: string | null,
	date: string,
	amount: number,
	options: {
		accountId?: string;
		status?: "pending" | "cleared";
		source?: string;
	} = {},
) {
	await ctx.db
		.insert(ctx.schema.transactions)
		.values({
			id: randomUUID(),
			account_id: options.accountId ?? account,
			category_id: categoryId,
			payment: amount < 0 ? -amount : null,
			deposit: amount > 0 ? amount : null,
			date,
			status: options.status ?? "cleared",
			source: options.source ?? "manual",
		})
		.run();
}

async function assign(
	categoryId: string,
	month: string,
	amount: number,
	carryover = false,
) {
	await ctx.db
		.insert(ctx.schema.monthly_budgets)
		.values({ category_id: categoryId, month, amount, carryover })
		.run();
}

const categoryIn = async (month: string, categoryId: string) =>
	(await budget.getBudgetView(month)).groups
		.flatMap((g) => g.categories)
		.find((c) => c.id === categoryId);

describe("Actual-style envelope budget", () => {
	it("builds To Budget from income and carries the leftover forward", async () => {
		const rent = await seedCategory();
		await tx(incomeCategoryId, "2026-01-01", 100_000);
		await assign(rent, "2026-01", 60_000);
		await assign(rent, "2026-02", 10_000);

		const jan = await budget.getBudgetView("2026-01");
		expect(jan).toMatchObject({
			income: 100_000,
			availableFunds: 100_000,
			budgeted: 60_000,
			toBudget: 40_000,
		});

		const feb = await budget.getBudgetView("2026-02");
		expect(feb).toMatchObject({
			income: 0,
			fromLastMonth: 40_000,
			availableFunds: 40_000,
			budgeted: 10_000,
			toBudget: 30_000,
		});
	});

	it("rolls a positive balance forward", async () => {
		const groceries = await seedCategory();
		await assign(groceries, "2026-01", 10_000);
		await tx(groceries, "2026-01-15", -4_000);

		expect(await categoryIn("2026-01", groceries)).toMatchObject({
			budgeted: 10_000,
			spent: -4_000,
			balance: 6_000,
		});
		expect(await categoryIn("2026-02", groceries)).toMatchObject({
			budgeted: 0,
			spent: 0,
			balance: 6_000,
		});
	});

	it("resets overspending to 0 and takes it from next month's To Budget", async () => {
		const dining = await seedCategory();
		await tx(incomeCategoryId, "2026-03-01", 50_000);
		await assign(dining, "2026-03", 5_000);
		await tx(dining, "2026-03-10", -8_000);

		expect((await categoryIn("2026-03", dining))?.balance).toBe(-3_000);
		expect((await budget.getBudgetView("2026-03")).toBudget).toBe(45_000);

		const apr = await budget.getBudgetView("2026-04");
		expect((await categoryIn("2026-04", dining))?.balance).toBe(0);
		expect(apr.lastMonthOverspent).toBe(-3_000);
		expect(apr.toBudget).toBe(42_000);
	});

	it("carries overspending forward instead when rollover is on", async () => {
		const dining = await seedCategory();
		await tx(incomeCategoryId, "2026-03-01", 50_000);
		await assign(dining, "2026-03", 5_000, true);
		await tx(dining, "2026-03-10", -8_000);

		const apr = await budget.getBudgetView("2026-04");
		expect((await categoryIn("2026-04", dining))?.balance).toBe(-3_000);
		expect(apr.lastMonthOverspent).toBe(0);
		expect(apr.toBudget).toBe(45_000);
	});

	it("keeps rolling over in months that have no budget row", async () => {
		const dining = await seedCategory();
		await tx(incomeCategoryId, "2026-03-01", 50_000);
		await assign(dining, "2026-03", 5_000);
		await actions.setCategoryCarryover({
			categoryId: dining,
			month: "2026-03",
			carryover: true,
		});
		await tx(dining, "2026-04-10", -8_000);

		expect((await categoryIn("2026-04", dining))?.carryover).toBe(true);
		const may = await budget.getBudgetView("2026-05");
		expect(await categoryIn("2026-05", dining)).toMatchObject({
			balance: -3_000,
			carryover: true,
		});
		expect(may.lastMonthOverspent).toBe(0);
	});

	it("holds money for next month", async () => {
		await tx(incomeCategoryId, "2026-05-01", 100_000);
		await ctx.db
			.insert(ctx.schema.budget_months)
			.values({ month: "2026-05", buffered: 30_000 })
			.run();

		expect(await budget.getBudgetView("2026-05")).toMatchObject({
			buffered: 30_000,
			toBudget: 70_000,
		});
		expect(await budget.getBudgetView("2026-06")).toMatchObject({
			fromLastMonth: 100_000,
			toBudget: 100_000,
		});
	});

	it("nets refunds and counts manual pending but not unreviewed imports", async () => {
		const shopping = await seedCategory();
		await assign(shopping, "2026-05", 10_000);
		await tx(shopping, "2026-05-05", -8_000);
		await tx(shopping, "2026-05-06", 2_000);
		await tx(shopping, "2026-05-07", -1_000, { status: "pending" });
		await tx(shopping, "2026-05-08", -4_000, {
			status: "pending",
			source: "email",
		});
		await tx(shopping, "2026-05-09", -500, { source: "email" });
		await tx(null, "2026-05-10", -700, {
			status: "pending",
			source: "email",
		});

		expect(await categoryIn("2026-05", shopping)).toMatchObject({
			spent: -7_500,
			balance: 2_500,
		});
		expect((await budget.getBudgetView("2026-05")).uncategorizedActivity).toBe(
			0,
		);
	});

	it("ignores off-budget accounts and reports uncategorized spending", async () => {
		const fuel = await seedCategory();
		const savings = await seedAccount("Savings", "off_budget");
		await tx(fuel, "2026-07-02", -5_000, { accountId: savings });
		await tx(null, "2026-07-03", -1_500);

		const jul = await budget.getBudgetView("2026-07");
		expect((await categoryIn("2026-07", fuel))?.spent).toBe(0);
		expect(jul.uncategorizedActivity).toBe(1_500);
		expect(jul.toBudget).toBe(0);
	});

	it("lists income separately and still counts hidden categories", async () => {
		const hidden = await seedCategory(true);
		await tx(incomeCategoryId, "2026-08-01", 20_000);
		await assign(hidden, "2026-08", 5_000);

		const aug = await budget.getBudgetView("2026-08");
		expect(aug.groups.some((g) => g.is_income)).toBe(false);
		expect(
			aug.incomeGroup?.categories.find((c) => c.id === incomeCategoryId),
		).toMatchObject({ received: 20_000 });
		expect((await categoryIn("2026-08", hidden))?.hidden).toBe(true);
		expect(aug.toBudget).toBe(15_000);
	});
});

describe("budget actions", () => {
	it("applies rollover to the month and every later month", async () => {
		const dining = await seedCategory();
		await assign(dining, "2026-09", 1_000);
		await assign(dining, "2026-11", 1_000);

		await actions.setCategoryCarryover({
			categoryId: dining,
			month: "2026-10",
			carryover: true,
		});

		expect((await categoryIn("2026-09", dining))?.carryover).toBe(false);
		expect((await categoryIn("2026-10", dining))?.carryover).toBe(true);
		expect((await categoryIn("2026-11", dining))?.carryover).toBe(true);

		await actions.setBudgetedAmount({
			categoryId: dining,
			month: "2026-10",
			amount: 0,
		});
		expect((await categoryIn("2026-10", dining))?.carryover).toBe(true);

		await actions.setBudgetedAmount({
			categoryId: dining,
			month: "2026-12",
			amount: 50,
		});
		expect((await categoryIn("2026-12", dining))?.carryover).toBe(true);
	});

	it("moves transactions and budgets to another category on delete", async () => {
		const old = await seedCategory();
		const target = await seedCategory();
		await tx(incomeCategoryId, "2026-01-01", 100_000);
		await assign(old, "2026-01", 50_000);
		await assign(target, "2026-01", 10_000);
		await assign(old, "2026-02", 5_000);
		await tx(old, "2026-01-10", -30_000);
		const before = (await budget.getBudgetView("2026-02")).toBudget;

		expect(
			await actions.deleteBudgetCategory({ categoryId: old }),
		).toMatchObject({ success: false });
		await actions.deleteBudgetCategory({
			categoryId: old,
			transferToId: target,
		});

		const feb = await budget.getBudgetView("2026-02");
		expect(feb.toBudget).toBe(before);
		expect(await categoryIn("2026-02", old)).toBeUndefined();
		expect(await categoryIn("2026-01", target)).toMatchObject({
			budgeted: 60_000,
			spent: -30_000,
		});
		expect(await categoryIn("2026-02", target)).toMatchObject({
			budgeted: 5_000,
			balance: 35_000,
		});
	});

	it("rejects a missing or income transfer target and changes nothing", async () => {
		const old = await seedCategory();
		await tx(old, "2026-01-10", -1_000);

		expect(
			await actions.deleteBudgetCategory({
				categoryId: old,
				transferToId: randomUUID(),
			}),
		).toMatchObject({
			success: false,
			message: expect.stringMatching(/not found/),
		});
		expect(
			await actions.deleteBudgetCategory({
				categoryId: old,
				transferToId: incomeCategoryId,
			}),
		).toMatchObject({
			success: false,
			message: expect.stringMatching(/expense/),
		});

		expect(await categoryIn("2026-01", old)).toMatchObject({ spent: -1_000 });
	});

	it("moves rollover flags to the target unless it has its own row", async () => {
		const old = await seedCategory();
		const target = await seedCategory();
		await assign(old, "2026-01", 1_000, true);
		await assign(old, "2026-02", 0, true);
		await assign(old, "2026-03", 2_000, true);
		await assign(target, "2026-03", 500, false);

		await actions.deleteBudgetCategory({
			categoryId: old,
			transferToId: target,
		});

		expect(await categoryIn("2026-01", target)).toMatchObject({
			budgeted: 1_000,
			carryover: true,
		});
		expect((await categoryIn("2026-02", target))?.carryover).toBe(true);
		expect(await categoryIn("2026-03", target)).toMatchObject({
			budgeted: 2_500,
			carryover: false,
		});
	});

	it("refuses to delete a category linked to a goal", async () => {
		const saving = await seedCategory();
		const target = await seedCategory();
		const goalId = randomUUID();
		await ctx.db
			.insert(ctx.schema.goals)
			.values({
				id: goalId,
				name: "Emergency fund",
				target_amount: 100_000,
				category_id: saving,
			})
			.run();

		expect(
			await actions.deleteBudgetCategory({ categoryId: saving }),
		).toMatchObject({
			success: false,
			message: expect.stringMatching(/Emergency fund/),
		});
		expect(
			await actions.deleteBudgetCategory({
				categoryId: saving,
				transferToId: target,
			}),
		).toMatchObject({
			success: false,
			message: expect.stringMatching(/Emergency fund/),
		});

		expect((await categoryIn("2026-01", saving))?.in_use).toBe(true);
		expect(
			await ctx.db
				.select()
				.from(ctx.schema.goals)
				.where(eq(ctx.schema.goals.id, goalId))
				.get(),
		).toBeDefined();
	});

	it("deletes an unused category without a transfer target", async () => {
		const empty = await seedCategory();
		expect((await categoryIn("2026-01", empty))?.in_use).toBe(false);
		await actions.deleteBudgetCategory({ categoryId: empty });
		expect(await categoryIn("2026-01", empty)).toBeUndefined();
	});

	it("moves a category to another expense group but not into income", async () => {
		const categoryId = await seedCategory();
		const targetGroup = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: targetGroup, name: `Target ${targetGroup}` })
			.run();
		const incomeGroup = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.is_income, true))
			.get();
		await expect(
			structure.moveBudgetCategory(categoryId, incomeGroup?.id ?? ""),
		).rejects.toThrow("income");
		await structure.moveBudgetCategory(categoryId, targetGroup);
		const moved = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.id, categoryId))
			.get();
		expect(moved?.group_id).toBe(targetGroup);
	});

	it("copies the previous month across a year boundary", async () => {
		const dining = await seedCategory();
		await assign(dining, "2025-12", 4_000);

		expect((await actions.copyPreviousMonthBudget("2026-01")).payload).toEqual({
			copied: 1,
		});
		expect((await categoryIn("2026-01", dining))?.budgeted).toBe(4_000);
	});

	it("copies last month only into categories that are empty or zero", async () => {
		const filled = await seedCategory();
		const zeroed = await seedCategory();
		const unset = await seedCategory();
		await assign(filled, "2026-03", 1_000);
		await assign(zeroed, "2026-03", 2_000);
		await assign(unset, "2026-03", 3_000);
		await assign(filled, "2026-04", 500);
		await assign(zeroed, "2026-04", 0);

		expect(await budget.copyBudgetFromMonth("2026-03", "2026-04")).toBe(2);
		expect((await categoryIn("2026-04", filled))?.budgeted).toBe(500);
		expect((await categoryIn("2026-04", zeroed))?.budgeted).toBe(2_000);
		expect((await categoryIn("2026-04", unset))?.budgeted).toBe(3_000);
	});

	it("reports nothing to copy when the previous month has no budget", async () => {
		expect(await budget.monthHasBudget("2027-02")).toBe(false);
		expect((await actions.copyPreviousMonthBudget("2027-03")).payload).toEqual({
			copied: 0,
		});
		expect(await actions.previousMonthHasBudget("2027-03")).toBe(false);
		await assign(await seedCategory(), "2027-02", 1_000);
		expect(await actions.previousMonthHasBudget("2027-03")).toBe(true);
	});

	it("caps a hold at what's left to budget and can reset it", async () => {
		await tx(incomeCategoryId, "2026-10-01", 40_000);

		expect(
			(await actions.holdForNextMonth({ month: "2026-10", amount: 1_000 }))
				.payload,
		).toEqual({
			buffered: 40_000,
		});
		expect((await budget.getBudgetView("2026-10")).toBudget).toBe(0);

		await actions.resetHold("2026-10");
		expect(await budget.getBudgetView("2026-10")).toMatchObject({
			buffered: 0,
			toBudget: 40_000,
		});
	});

	it("fills a recurring category once income arrives, then leaves it alone", async () => {
		const rent = await seedCategory();
		await actions.setCategoryRecurring({ categoryId: rent, amount: 500 });

		await mutations.applyRecurringBudgets("2026-11");
		expect((await categoryIn("2026-11", rent))?.budgeted).toBe(0);

		await tx(incomeCategoryId, "2026-11-01", 80_000);
		await mutations.applyRecurringBudgets("2026-11");
		expect(await categoryIn("2026-11", rent)).toMatchObject({
			budgeted: 50_000,
			recurring: 50_000,
		});

		await actions.setBudgetedAmount({
			categoryId: rent,
			month: "2026-11",
			amount: 0,
		});
		await mutations.applyRecurringBudgets("2026-11");
		expect((await categoryIn("2026-11", rent))?.budgeted).toBe(0);
	});

	it("tops a recurring category up as more income comes in", async () => {
		const rent = await seedCategory();
		await mutations.setCategoryRecurring(rent, 50_000);

		await tx(incomeCategoryId, "2026-11-01", 30_000);
		await mutations.applyRecurringBudgets("2026-11");
		expect(await budget.getBudgetView("2026-11")).toMatchObject({
			toBudget: 0,
		});
		expect((await categoryIn("2026-11", rent))?.budgeted).toBe(30_000);

		await tx(incomeCategoryId, "2026-11-15", 40_000);
		await mutations.applyRecurringBudgets("2026-11");
		expect((await categoryIn("2026-11", rent))?.budgeted).toBe(50_000);
		expect((await budget.getBudgetView("2026-11")).toBudget).toBe(20_000);
	});
});

const withAbortTrigger = async (
	table: string,
	when: "BEFORE INSERT" | "BEFORE UPDATE" | "BEFORE DELETE",
	body: string,
	fn: () => Promise<void>,
) => {
	const name = `fail_${randomUUID().replace(/-/g, "")}`;
	ctx.sqlite.exec(
		`CREATE TRIGGER ${name} ${when} ON ${table} BEGIN SELECT RAISE(ABORT,'boom') WHERE ${body}; END`,
	);
	try {
		await fn();
	} finally {
		ctx.sqlite.exec(`DROP TRIGGER ${name}`);
	}
};

describe("transaction rollback", () => {
	it("rolls back setBudgetedAmount when the write fails", async () => {
		const category = await seedCategory();
		await assign(category, "2026-01", 10_000);
		await withAbortTrigger(
			"monthly_budgets",
			"BEFORE UPDATE",
			`NEW.category_id = '${category}'`,
			async () => {
				await expect(
					mutations.setBudgetedAmount(category, "2026-01", 20_000),
				).rejects.toThrow();
			},
		);
		expect((await categoryIn("2026-01", category))?.budgeted).toBe(10_000);
	});

	it("rolls back setCategoryCarryover when a later write fails", async () => {
		const category = await seedCategory();
		await assign(category, "2026-01", 1_000, false);
		await assign(category, "2026-02", 1_000, false);
		await withAbortTrigger(
			"monthly_budgets",
			"BEFORE UPDATE",
			`NEW.month = '2026-02' AND NEW.category_id = '${category}'`,
			async () => {
				await expect(
					mutations.setCategoryCarryover(category, "2026-01", true),
				).rejects.toThrow();
			},
		);
		expect((await categoryIn("2026-01", category))?.carryover).toBe(false);
		expect((await categoryIn("2026-02", category))?.carryover).toBe(false);
	});

	it("rolls back transferBetweenCategories when second write fails", async () => {
		const from = await seedCategory();
		const to = await seedCategory();
		await assign(from, "2026-01", 10_000);
		await withAbortTrigger(
			"monthly_budgets",
			"BEFORE INSERT",
			`NEW.category_id = '${to}'`,
			async () => {
				await expect(
					mutations.transferBetweenCategories(from, to, "2026-01", 2_000),
				).rejects.toThrow();
			},
		);
		expect((await categoryIn("2026-01", from))?.budgeted).toBe(10_000);
		expect((await categoryIn("2026-01", to))?.budgeted).toBe(0);
	});

	it("rolls back applyRecurringBudgets when marking filled fails", async () => {
		const rent = await seedCategory();
		await mutations.setCategoryRecurring(rent, 50_000);
		await tx(incomeCategoryId, "2026-11-01", 80_000);
		await withAbortTrigger(
			"budget_months",
			"BEFORE INSERT",
			`NEW.recurring_filled = 1`,
			async () => {
				await expect(
					mutations.applyRecurringBudgets("2026-11"),
				).rejects.toThrow();
			},
		);
		expect((await categoryIn("2026-11", rent))?.budgeted).toBe(0);
	});

	it("rolls back copyBudgetFromMonth when a later insert fails", async () => {
		const a = await seedCategory();
		const b = await seedCategory();
		await assign(a, "2026-01", 1_000);
		await assign(b, "2026-01", 2_000);
		await withAbortTrigger(
			"monthly_budgets",
			"BEFORE INSERT",
			`NEW.month = '2026-02' AND NEW.category_id = '${b}'`,
			async () => {
				await expect(
					budget.copyBudgetFromMonth("2026-01", "2026-02"),
				).rejects.toThrow();
			},
		);
		expect((await categoryIn("2026-02", a))?.budgeted ?? 0).toBe(0);
		expect((await categoryIn("2026-02", b))?.budgeted ?? 0).toBe(0);
	});
});

describe("budget-structure rollback", () => {
	it("rolls back createBudgetGroup when resequence fails", async () => {
		const before = (await budget.getBudgetView("2026-01")).groups.length;
		await withAbortTrigger(
			"category_group",
			"BEFORE UPDATE",
			"NEW.sort_order IS NOT NULL",
			async () => {
				await expect(structure.createBudgetGroup("Oops")).rejects.toThrow();
			},
		);
		expect((await budget.getBudgetView("2026-01")).groups.length).toBe(before);
	});

	it("rolls back deleteBudgetGroup when resequence fails", async () => {
		const groupId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: `G ${groupId}`, sort_order: 500 })
			.run();
		await withAbortTrigger(
			"category_group",
			"BEFORE UPDATE",
			"NEW.sort_order IS NOT NULL",
			async () => {
				await expect(structure.deleteBudgetGroup(groupId)).rejects.toThrow();
			},
		);
		const row = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.id, groupId))
			.get();
		expect(row).toBeDefined();
	});

	it("rolls back reorderBudgetGroups when a later write fails", async () => {
		const g1 = randomUUID();
		const g2 = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: g1, name: `A ${g1}`, sort_order: 1 })
			.run();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: g2, name: `B ${g2}`, sort_order: 2 })
			.run();
		await withAbortTrigger(
			"category_group",
			"BEFORE UPDATE",
			`NEW.id = '${g2}'`,
			async () => {
				await expect(structure.reorderBudgetGroups([g2, g1])).rejects.toThrow();
			},
		);
		const rows = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.id, g1))
			.get();
		expect(rows?.sort_order).toBe(1);
	});

	it("rolls back createBudgetCategory when insert fails", async () => {
		const groupId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: `G ${groupId}` })
			.run();
		const before = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.group_id, groupId))
			.all();
		await withAbortTrigger(
			"categories",
			"BEFORE INSERT",
			`NEW.group_id = '${groupId}'`,
			async () => {
				await expect(
					structure.createBudgetCategory(groupId, "Nope"),
				).rejects.toThrow();
			},
		);
		const after = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.group_id, groupId))
			.all();
		expect(after.length).toBe(before.length);
	});

	it("rolls back deleteBudgetCategory when delete fails", async () => {
		const cat = await seedCategory();
		const target = await seedCategory();
		await assign(cat, "2026-01", 5_000);
		await tx(cat, "2026-01-01", -100);
		await withAbortTrigger(
			"categories",
			"BEFORE DELETE",
			`OLD.id = '${cat}'`,
			async () => {
				await expect(
					structure.deleteBudgetCategory(cat, target),
				).rejects.toThrow();
			},
		);
		expect(await categoryIn("2026-01", cat)).toBeDefined();
		expect((await categoryIn("2026-01", target))?.budgeted ?? 0).toBe(0);
	});
});
