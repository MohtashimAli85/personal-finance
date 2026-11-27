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
