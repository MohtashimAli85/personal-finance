import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let goalLib: typeof import("@/lib/goal");

beforeAll(async () => {
	ctx = await createTestDb();
	goalLib = await import("@/lib/goal");
});

afterAll(() => ctx.cleanup());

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

describe("computeGoalProgress", () => {
	const computeGoalProgress: typeof import("@/lib/goal").computeGoalProgress = (
		input,
	) => goalLib.computeGoalProgress(input);

	const base = { currentMonth: "2026-10", budgetedThisMonth: 0 };

	it("spreads what's left over the months to the deadline", () => {
		const progress = computeGoalProgress({
			...base,
			targetAmount: 90_000_00,
			available: 0,
			targetMonth: "2026-12",
		});
		expect(progress.monthsLeft).toBe(3);
		expect(progress.requiredPerMonth).toBe(30_000_00);
		expect(progress.status).toBe("to_do");
	});

	it("is behind when money is budgeted but short, or only this month is left", () => {
		expect(
			computeGoalProgress({
				...base,
				targetAmount: 90_000_00,
				available: 10_000_00,
				budgetedThisMonth: 10_000_00,
				targetMonth: "2026-12",
			}).status,
		).toBe("behind");
		expect(
			computeGoalProgress({
				...base,
				targetAmount: 90_000_00,
				available: 0,
				targetMonth: "2026-10",
			}).status,
		).toBe("behind");
	});

	it("rounds the monthly need up to a whole currency unit", () => {
		expect(
			computeGoalProgress({
				...base,
				targetAmount: 30_000_00,
				available: 0,
				targetMonth: "2027-04",
			}),
		).toMatchObject({ monthsLeft: 7, requiredPerMonth: 4_286_00 });
		expect(
			computeGoalProgress({
				...base,
				targetAmount: 90_000_00,
				available: 0,
				targetMonth: "2026-12",
			}).requiredPerMonth,
		).toBe(30_000_00);
	});

	it("is on track when this month's budget covers the monthly need", () => {
		const progress = computeGoalProgress({
			...base,
			targetAmount: 90_000_00,
			available: 30_000_00,
			budgetedThisMonth: 30_000_00,
			targetMonth: "2026-12",
		});
		expect(progress.requiredPerMonth).toBe(30_000_00);
		expect(progress.saved).toBe(30_000_00);
		expect(progress.remaining).toBe(60_000_00);
		expect(progress.status).toBe("on_track");
	});

	it("handles funded, overdue and no-deadline goals", () => {
		expect(
			computeGoalProgress({
				...base,
				targetAmount: 100,
				available: 150,
				targetMonth: "2026-11",
			}),
		).toMatchObject({ status: "funded", remaining: 0, percent: 100 });

		expect(
			computeGoalProgress({
				...base,
				targetAmount: 100,
				available: 50,
				targetMonth: "2026-09",
			}),
		).toMatchObject({
			status: "overdue",
			monthsLeft: 0,
			requiredPerMonth: null,
		});

		expect(
			computeGoalProgress({
				...base,
				targetAmount: 100,
				available: 50,
				targetMonth: null,
			}),
		).toMatchObject({
			status: "no_deadline",
			requiredPerMonth: null,
			percent: 50,
		});
	});

	it("never reports negative progress", () => {
		const progress = computeGoalProgress({
			...base,
			targetAmount: 100,
			available: -40,
			targetMonth: null,
		});
		expect(progress.percent).toBe(0);
		expect(progress.remaining).toBe(140);
	});
});

describe("goal records", () => {
	it("creates a backing category in the Savings Goals group", async () => {
		const id = await goalLib.createGoalRecord({
			name: "Laptop",
			targetAmount: 250_000_00,
			targetMonth: "2027-06",
		});
		const goal = await ctx.db
			.select()
			.from(ctx.schema.goals)
			.where(eq(ctx.schema.goals.id, id))
			.get();
		const category = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.id, goal?.category_id ?? ""))
			.get();
		const group = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.id, category?.group_id ?? ""))
			.get();
		expect(category?.name).toBe("Laptop");
		expect(group?.name).toBe(goalLib.SAVINGS_GROUP_NAME);

		await goalLib.createGoalRecord({ name: "Trip", targetAmount: 100 });
		const groups = await ctx.db
			.select()
			.from(ctx.schema.category_group)
			.where(eq(ctx.schema.category_group.name, goalLib.SAVINGS_GROUP_NAME))
			.all();
		expect(groups).toHaveLength(1);
	});

	it("refuses a name that clashes with an existing category", async () => {
		await expect(
			goalLib.createGoalRecord({ name: "laptop", targetAmount: 100 }),
		).rejects.toThrow(goalLib.GoalError);
	});

	it("links an existing category but only once", async () => {
		const groupId = randomUUID();
		const categoryId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: "Long term" })
			.run();
		await ctx.db
			.insert(ctx.schema.categories)
			.values({ id: categoryId, name: "Emergency fund", group_id: groupId })
			.run();

		await goalLib.createGoalRecord({
			name: "Emergency",
			targetAmount: 100,
			categoryId,
		});
		await expect(
			goalLib.createGoalRecord({
				name: "Emergency 2",
				targetAmount: 100,
				categoryId,
			}),
		).rejects.toThrow(/already backs/);
	});

	it("reads progress from the category's envelope balance", async () => {
		const accountId = randomUUID();
		await ctx.db
			.insert(ctx.schema.accounts)
			.values({ id: accountId, name: "Bank" })
			.run();
		const id = await goalLib.createGoalRecord({
			name: "Motorbike fund",
			targetAmount: 120_000_00,
			targetMonth: "2027-03",
		});
		const categoryId =
			(
				await ctx.db
					.select()
					.from(ctx.schema.goals)
					.where(eq(ctx.schema.goals.id, id))
					.get()
			)?.category_id ?? "";
		await ctx.db
			.insert(ctx.schema.monthly_budgets)
			.values([
				{ category_id: categoryId, month: "2026-09", amount: 20_000_00 },
				{ category_id: categoryId, month: "2026-10", amount: 20_000_00 },
			])
			.run();

		const motorbike = (await goalLib.getGoals({ month: "2026-10" })).find(
			(goal) => goal.id === id,
		);
		expect(motorbike).toMatchObject({
			saved: 40_000_00,
			remaining: 80_000_00,
			budgetedThisMonth: 20_000_00,
			monthsLeft: 6,
			requiredPerMonth: 16_667_00,
			status: "on_track",
		});
	});

	it("renames the category along with the goal, archives and deletes", async () => {
		const id = await goalLib.createGoalRecord({
			name: "Phone",
			targetAmount: 100,
		});
		await goalLib.updateGoalRecord(id, {
			name: "New phone",
			targetAmount: 200,
		});
		const goal = (await goalLib.getGoals({ month: "2026-10" })).find(
			(item) => item.id === id,
		);
		expect(goal).toMatchObject({
			name: "New phone",
			categoryName: "New phone",
			targetAmount: 200,
		});

		await goalLib.setGoalArchived(id, true);
		expect(
			(await goalLib.getGoals({ month: "2026-10" })).some(
				(item) => item.id === id,
			),
		).toBe(false);
		expect(
			(
				await goalLib.getGoals({ month: "2026-10", includeArchived: true })
			).some((item) => item.id === id),
		).toBe(true);

		await goalLib.deleteGoalRecord(id);
		const category = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.name, "New phone"))
			.get();
		expect(category).toBeDefined();
	});

	it("rolls back createGoalRecord when goal insert fails", async () => {
		const before = await ctx.db.select().from(ctx.schema.goals).all();
		await withAbortTrigger("goals", "BEFORE INSERT", "1=1", async () => {
			await expect(
				goalLib.createGoalRecord({ name: "Rollback goal", targetAmount: 100 }),
			).rejects.toThrow();
		});
		const after = await ctx.db.select().from(ctx.schema.goals).all();
		expect(after.length).toBe(before.length);
		const strayCategory = await ctx.db
			.select()
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.name, "Rollback goal"))
			.get();
		expect(strayCategory).toBeUndefined();
	});

	it("rolls back updateGoalRecord when category rename fails", async () => {
		const id = await goalLib.createGoalRecord({
			name: "Rename rollback",
			targetAmount: 100,
		});
		const goal = await ctx.db
			.select()
			.from(ctx.schema.goals)
			.where(eq(ctx.schema.goals.id, id))
			.get();
		await withAbortTrigger(
			"categories",
			"BEFORE UPDATE",
			`NEW.id = '${goal?.category_id ?? ""}'`,
			async () => {
				await expect(
					goalLib.updateGoalRecord(id, { name: "Should not stick" }),
				).rejects.toThrow();
			},
		);
		const after = await ctx.db
			.select()
			.from(ctx.schema.goals)
			.where(eq(ctx.schema.goals.id, id))
			.get();
		expect(after?.name).toBe("Rename rollback");
	});
});
