import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let review: typeof import("@/lib/bank-review");

beforeAll(async () => {
	ctx = await createTestDb();
	review = await import("@/lib/bank-review");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.rejected_bank_imports).run();
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.accounts).run();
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

async function seedPending() {
	const accountId = randomUUID();
	await ctx.db
		.insert(ctx.schema.accounts)
		.values({ id: accountId, name: "Bank" })
		.run();
	const id = randomUUID();
	await ctx.db
		.insert(ctx.schema.transactions)
		.values({
			id,
			account_id: accountId,
			payment: 1000,
			date: "2026-10-01",
			status: "pending",
			source: "email",
			external_hash: `hash-${id}`,
		})
		.run();
	return { accountId, id };
}

describe("bank review", () => {
	it("accepts pending transactions", async () => {
		const { id } = await seedPending();
		const groupId = randomUUID();
		const categoryId = randomUUID();
		await ctx.db
			.insert(ctx.schema.category_group)
			.values({ id: groupId, name: "Group" })
			.run();
		await ctx.db
			.insert(ctx.schema.categories)
			.values({ id: categoryId, name: "Food", group_id: groupId })
			.run();
		await review.acceptBankTransactions([{ id, categoryId }]);
		const row = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.id, id))
			.get();
		expect(row?.status).toBe("cleared");
		expect(row?.category_id).toBe(categoryId);
	});

	it("rejects pending transactions and records hash", async () => {
		const { id } = await seedPending();
		await review.rejectBankTransactions([id]);
		const row = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.id, id))
			.get();
		expect(row).toBeUndefined();
		const rejected = await ctx.db
			.select()
			.from(ctx.schema.rejected_bank_imports)
			.all();
		expect(rejected).toHaveLength(1);
	});

	it("rolls back acceptBankTransactions when update fails", async () => {
		const { id } = await seedPending();
		await withAbortTrigger(
			"transactions",
			"BEFORE UPDATE",
			`NEW.id = '${id}'`,
			async () => {
				await expect(
					review.acceptBankTransactions([{ id, categoryId: null }]),
				).rejects.toThrow();
			},
		);
		const row = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.id, id))
			.get();
		expect(row?.status).toBe("pending");
	});

	it("rolls back rejectBankTransactions when delete fails", async () => {
		const { id } = await seedPending();
		await withAbortTrigger(
			"transactions",
			"BEFORE DELETE",
			`OLD.id = '${id}'`,
			async () => {
				await expect(review.rejectBankTransactions([id])).rejects.toThrow();
			},
		);
		const row = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.id, id))
			.get();
		expect(row).toBeDefined();
		const rejected = await ctx.db
			.select()
			.from(ctx.schema.rejected_bank_imports)
			.all();
		expect(rejected).toHaveLength(0);
	});
});
