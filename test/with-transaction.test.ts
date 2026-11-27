import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
	ctx = await createTestDb();
});

describe("withTransaction", () => {
	it("rolls back every write when the callback throws", async () => {
		const { withTransaction } = await import("@/lib/db");
		const accountId = ctx.makeAccount({ name: "Wallet" });
		try {
			await withTransaction(async (tx) => {
				await tx
					.insert(ctx.schema.transactions)
					.values({
						id: randomUUID(),
						account_id: accountId,
						payment: 500,
						date: "2026-10-01",
					})
					.run();
				throw new Error("boom");
			});
		} catch {}
		const rows = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.account_id, accountId))
			.all();
		// need eq import
		expect(rows).toHaveLength(0);
	});

	it("runs two concurrent transactions to completion in order", async () => {
		const { withTransaction } = await import("@/lib/db");
		const accountId = ctx.makeAccount({ name: "Wallet2" });
		const order: string[] = [];
		const first = withTransaction(async (tx) => {
			await tx
				.insert(ctx.schema.transactions)
				.values({
					id: randomUUID(),
					account_id: accountId,
					payment: 100,
					date: "2026-10-01",
				})
				.run();
			order.push("first");
		});
		const second = withTransaction(async (tx) => {
			await tx
				.insert(ctx.schema.transactions)
				.values({
					id: randomUUID(),
					account_id: accountId,
					payment: 200,
					date: "2026-10-02",
				})
				.run();
			order.push("second");
		});
		await Promise.all([first, second]);
		expect(order).toEqual(["first", "second"]);
		const rows = await ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.account_id, accountId))
			.all();
		expect(rows).toHaveLength(2);
	});

	it("a read started while a transaction is open does not see uncommitted rows", async () => {
		const { withTransaction } = await import("@/lib/db");
		const accountId = ctx.makeAccount({ name: "Wallet3" });
		let resolveRelease: () => void;
		const released = new Promise<void>((resolve) => {
			resolveRelease = resolve;
		});
		const txPromise = withTransaction(async (tx) => {
			await tx
				.insert(ctx.schema.transactions)
				.values({
					id: randomUUID(),
					account_id: accountId,
					payment: 999,
					date: "2026-10-03",
				})
				.run();
			await released;
			throw new Error("rollback");
		});
		const readPromise = ctx.db
			.select()
			.from(ctx.schema.transactions)
			.where(eq(ctx.schema.transactions.account_id, accountId))
			.all();
		// give the read a chance to settle if it is not blocked
		await new Promise((resolve) => setTimeout(resolve, 50));
		resolveRelease!();
		await txPromise.catch(() => undefined);
		const rows = await readPromise;
		expect(rows).toHaveLength(0);
	});
});
