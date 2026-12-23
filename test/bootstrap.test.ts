import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let bootstrap: typeof import("@/lib/db/bootstrap-shared");

beforeAll(async () => {
	ctx = await createTestDb();
	bootstrap = await import("@/lib/db/bootstrap-shared");
});

afterAll(() => ctx.cleanup());

describe("bootstrapDatabase", () => {
	it("is idempotent", async () => {
		const snapshot = async () => {
			const groups = await ctx.db
				.select({
					id: ctx.schema.category_group.id,
					name: ctx.schema.category_group.name,
					sort_order: ctx.schema.category_group.sort_order,
					is_income: ctx.schema.category_group.is_income,
				})
				.from(ctx.schema.category_group)
				.orderBy(ctx.schema.category_group.id)
				.all();
			const cats = await ctx.db
				.select({
					id: ctx.schema.categories.id,
					name: ctx.schema.categories.name,
					group_id: ctx.schema.categories.group_id,
					sort_order: ctx.schema.categories.sort_order,
				})
				.from(ctx.schema.categories)
				.orderBy(ctx.schema.categories.id)
				.all();
			const settings = await ctx.db
				.select()
				.from(ctx.schema.app_settings)
				.orderBy(ctx.schema.app_settings.key)
				.all();
			return { groups, cats, settings };
		};

		const before = await snapshot();
		await bootstrap.bootstrapDatabase();
		const afterFirst = await snapshot();
		await bootstrap.bootstrapDatabase();
		const afterSecond = await snapshot();

		expect(afterFirst).toEqual(before);
		expect(afterSecond).toEqual(before);
	});

	it("rolls back backfill when the transaction fails", async () => {
		await ctx.db.delete(ctx.schema.app_settings).run();
		await ctx.db
			.insert(ctx.schema.gmail_messages)
			.values({
				id: "msg-1",
				from: "alerts@bank.com",
				subject: "Debit",
				date: "2026-01-01T00:00:00Z",
				body_text: "Amount: INR 100.00 debited on 2026-01-01",
			})
			.run();
		const accountId = ctx.makeAccount({ name: "B" });
		await ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: "tx-legacy",
				account_id: accountId,
				date: "2026-01-01",
				payment: 10000,
				source: "email",
				external_hash: "legacy-hash",
			})
			.run();

		await ctx.db.run(
			sql.raw(
				"CREATE TRIGGER fail_backfill BEFORE INSERT ON app_settings WHEN NEW.key = 'email_hash_backfill_done' BEGIN SELECT RAISE(ABORT, 'boom'); END",
			),
		);
		try {
			await expect(
				bootstrap.backfillEmailTransactionHashes(),
			).rejects.toThrow();
			const tx = await ctx.db
				.select({ external_hash: ctx.schema.transactions.external_hash })
				.from(ctx.schema.transactions)
				.where(eq(ctx.schema.transactions.id, "tx-legacy"))
				.get();
			expect(tx?.external_hash).toBe("legacy-hash");
			const done = await ctx.db
				.select({ key: ctx.schema.app_settings.key })
				.from(ctx.schema.app_settings)
				.where(eq(ctx.schema.app_settings.key, "email_hash_backfill_done"))
				.get();
			expect(done).toBeUndefined();
		} finally {
			await ctx.db.run(sql.raw("DROP TRIGGER IF EXISTS fail_backfill"));
		}
	});
});

describe("normalizeCategoryGroupState", () => {
	const totalChanges = () =>
		ctx.sqlite.prepare("SELECT total_changes()").pluck().get();

	const seed = (
		groups: [id: string, name: string, sort: number, income?: boolean][],
		cats: [name: string, groupId: string, sort: number][],
	) => {
		ctx.sqlite.exec(
			"DROP TRIGGER IF EXISTS prevent_income_group_delete; DELETE FROM categories; DELETE FROM category_group",
		);
		const group = ctx.sqlite.prepare(
			"INSERT INTO category_group (id, name, sort_order, is_income) VALUES (?, ?, ?, ?)",
		);
		for (const [id, name, sort, income] of groups) {
			group.run(id, name, sort, income ? 1 : 0);
		}
		const category = ctx.sqlite.prepare(
			"INSERT INTO categories (id, name, group_id, sort_order) VALUES (?, ?, ?, ?)",
		);
		for (const [name, groupId, sort] of cats) {
			category.run(name, name, groupId, sort);
		}
	};

	const groups = () =>
		ctx.sqlite
			.prepare(
				"SELECT name, sort_order, is_income FROM category_group ORDER BY sort_order, id",
			)
			.raw()
			.all();
	const cats = () =>
		ctx.sqlite
			.prepare(
				"SELECT c.name, g.name, c.sort_order FROM categories c JOIN category_group g ON g.id = c.group_id ORDER BY g.sort_order, c.sort_order",
			)
			.raw()
			.all();

	it("writes nothing on a normal launch", async () => {
		await bootstrap.bootstrapDatabase();
		const before = totalChanges();
		await bootstrap.bootstrapDatabase();
		expect(totalChanges()).toBe(before);
	});

	it("repairs gaps, ties and a wrongly flagged income group", async () => {
		seed(
			[
				["c", "Bills", 7],
				["b", "Food", 7, true],
				["a", "income", 3],
				["d", "INCOME", 1],
			],
			[
				["Water", "c", 4],
				["Gas", "c", 4],
				["Salary", "a", 9],
			],
		);

		await bootstrap.normalizeCategoryGroupState();

		expect(groups()).toEqual([
			["INCOME", 1, 0],
			["Food", 2, 0],
			["Bills", 3, 0],
			["income", 9999, 1],
		]);
		expect(cats()).toEqual([
			["Gas", "Bills", 1],
			["Water", "Bills", 2],
			["Salary", "income", 1],
		]);
		const before = totalChanges();
		await bootstrap.normalizeCategoryGroupState();
		expect(totalChanges()).toBe(before);
	});

	it("creates a missing income group and category", async () => {
		seed([["a", "Bills", 5, true]], []);

		await bootstrap.normalizeCategoryGroupState();

		expect(groups()).toEqual([
			["Bills", 1, 0],
			["Income", 9999, 1],
		]);
		expect(cats()).toEqual([["Income", "Income", 1]]);
	});
});
