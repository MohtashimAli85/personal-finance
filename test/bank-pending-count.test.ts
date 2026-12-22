import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let countPendingBankTransactions: typeof import("@/lib/bank-transaction").countPendingBankTransactions;

beforeAll(async () => {
	ctx = await createTestDb();
	({ countPendingBankTransactions } = await import("@/lib/bank-transaction"));
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.accounts).run();
});

const insert = (
	account_id: string,
	extra: Partial<typeof ctx.schema.transactions.$inferInsert>,
) =>
	ctx.db
		.insert(ctx.schema.transactions)
		.values({
			id: randomUUID(),
			account_id,
			date: "2026-12-01",
			payment: 100,
			...extra,
		})
		.run();

describe("countPendingBankTransactions", () => {
	it("counts only pending bank imports", async () => {
		const account = ctx.makeAccount({ name: "Bank" });
		await insert(account, { source: "email", status: "pending" });
		await insert(account, { source: "email", status: "pending" });
		await insert(account, { source: "email", status: "cleared" });
		await insert(account, { source: "manual", status: "pending" });

		expect(await countPendingBankTransactions()).toBe(2);
	});

	it("is zero when nothing is waiting", async () => {
		expect(await countPendingBankTransactions()).toBe(0);
	});
});
