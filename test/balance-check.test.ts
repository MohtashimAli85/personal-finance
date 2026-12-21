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
	it("books each account's adjustment on that account and marks verified", async () => {
		const { saveBalanceCheck } = await import(
			"@/app/actions/balance-check/mutations"
		);
		const { getBalanceVerifiedAt } = await import("@/lib/balance-check");
		const bank = makeAccount(100000);
		const cash = makeAccount(50000);
		const food = await makeCategory();
		const salary = await makeCategory();

		const result = await saveBalanceCheck({
			adjustments: [
				{ accountId: bank, categoryId: food, amount: -30 },
				{ accountId: cash, categoryId: salary, amount: 5 },
			],
		});

		expect(result.success).toBe(true);
		expect(ctx.balanceOf(bank)).toBe(97000);
		expect(ctx.balanceOf(cash)).toBe(50500);
		const rows = (
			await ctx.db
				.select()
				.from(ctx.schema.transactions)
				.where(eq(ctx.schema.transactions.account_id, bank))
				.all()
		).filter((row) => row.notes === "Balance adjustment");
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			category_id: food,
			payment: 3000,
			deposit: null,
			status: "cleared",
		});
		expect(await getBalanceVerifiedAt()).not.toBeNull();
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
					source: "email",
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
				saveBalanceCheckRecord([{ accountId, categoryId, amount: -3000 }]),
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
