import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
	ctx = await createTestDb();
});

const makeAccount = (balance: number, closed = false) =>
	ctx.makeAccount({ closed_at: closed ? "2026-01-01" : null }, balance);

async function makeCategory() {
	const groupId = randomUUID();
	const id = randomUUID();
	await ctx.db
		.insert(ctx.schema.category_group)
		.values({ id: groupId, name: `Group ${groupId}` })
		.run();
	await ctx.db
		.insert(ctx.schema.categories)
		.values({ id, name: `Category ${id}`, group_id: groupId })
		.run();
	return id;
}

describe("balance check", () => {
	it("books adjustments as cleared transactions and marks verified", async () => {
		const { saveBalanceCheck } = await import(
			"@/app/actions/balance-check/mutations"
		);
		const { getBalanceVerifiedAt } = await import("@/lib/balance-check");
		const accountId = makeAccount(100000);
		const food = await makeCategory();
		const salary = await makeCategory();

		const result = await saveBalanceCheck({
			accountId,
			adjustments: [
				{ categoryId: food, amount: -30 },
				{ categoryId: salary, amount: 5 },
			],
		});

		expect(result.success).toBe(true);
		expect(ctx.balanceOf(accountId)).toBe(97500);
		const rows = (
			await ctx.db
				.select()
				.from(ctx.schema.transactions)
				.where(eq(ctx.schema.transactions.account_id, accountId))
				.all()
		).filter((row) => row.notes === "Balance adjustment");
		expect(rows).toHaveLength(2);
		expect(rows.find((row) => row.category_id === food)).toMatchObject({
			payment: 3000,
			deposit: null,
			status: "cleared",
			notes: "Balance adjustment",
		});
		expect(rows.find((row) => row.category_id === salary)?.deposit).toBe(500);
		expect(await getBalanceVerifiedAt()).not.toBeNull();
	});

	it("requires an account when there are adjustments", async () => {
		const { saveBalanceCheck } = await import(
			"@/app/actions/balance-check/mutations"
		);
		const result = await saveBalanceCheck({
			accountId: null,
			adjustments: [{ categoryId: null, amount: -1 }],
		});
		expect(result.success).toBe(false);
	});

	it("sums pending rows of open accounts only", async () => {
		const { getPendingTotal } = await import("@/lib/balance-check");
		const before = await getPendingTotal();
		const open = makeAccount(0);
		const closed = makeAccount(0, true);
		for (const [accountId, payment] of [
			[open, 2500],
			[closed, 9999],
		] as const) {
			await ctx.db
				.insert(ctx.schema.transactions)
				.values({
					id: randomUUID(),
					account_id: accountId,
					payment,
					date: "2026-10-01",
					status: "pending",
				})
				.run();
		}
		expect((await getPendingTotal()) - before).toBe(-2500);
	});

	it("rolls back saveBalanceCheckRecord when verification write fails", async () => {
		const { saveBalanceCheckRecord } = await import("@/lib/balance-check");
		const accountId = makeAccount(100000);
		const categoryId = await makeCategory();
		const trigger = `fail_${randomUUID().replace(/-/g, "")}`;
		ctx.sqlite.exec(
			`CREATE TRIGGER ${trigger} BEFORE INSERT ON app_settings BEGIN SELECT RAISE(ABORT,'boom') WHERE NEW.key = 'balance_verified_at'; END`,
		);
		try {
			await expect(
				saveBalanceCheckRecord(accountId, [{ categoryId, amount: -30 }]),
			).rejects.toThrow();
		} finally {
			ctx.sqlite.exec(`DROP TRIGGER ${trigger}`);
		}
		expect(ctx.balanceOf(accountId)).toBe(100000);
		const rows = (
			await ctx.db
				.select()
				.from(ctx.schema.transactions)
				.where(eq(ctx.schema.transactions.account_id, accountId))
				.all()
		).filter((row) => row.notes === "Balance adjustment");
		expect(rows).toHaveLength(0);
	});
});
