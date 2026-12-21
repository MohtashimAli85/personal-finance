import { randomUUID } from "node:crypto";
import { subDays } from "date-fns";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { toDateKey } from "@/lib/date";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
	ctx = await createTestDb();
});

async function makeGroup(isIncome: boolean) {
	const id = randomUUID();
	await ctx.db
		.insert(ctx.schema.category_group)
		.values({ id, name: `Group ${id}`, is_income: isIncome })
		.run();
	return id;
}

async function incomeGroupId() {
	const group = await ctx.db
		.select({ id: ctx.schema.category_group.id })
		.from(ctx.schema.category_group)
		.where(eq(ctx.schema.category_group.is_income, true))
		.get();
	return group?.id ?? makeGroup(true);
}

async function makeCategory(groupId: string) {
	const id = randomUUID();
	await ctx.db
		.insert(ctx.schema.categories)
		.values({ id, name: `Category ${id}`, group_id: groupId })
		.run();
	return id;
}

function addUses(
	accountId: string,
	categoryId: string,
	count: number,
	date: string,
) {
	for (let i = 0; i < count; i++) {
		ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: randomUUID(),
				account_id: accountId,
				category_id: categoryId,
				payment: 100,
				date,
			})
			.run();
	}
}

describe("getFrequentCategoryIds", () => {
	it("ranks expense categories by recent use and ignores income and old rows", async () => {
		const { getFrequentCategoryIds } = await import("@/lib/category");
		const accountId = ctx.makeAccount();
		const recent = toDateKey(subDays(new Date(), 10));
		const expense = await makeGroup(false);
		const income = await incomeGroupId();
		const food = await makeCategory(expense);
		const fuel = await makeCategory(expense);
		const old = await makeCategory(expense);
		const salary = await makeCategory(income);
		addUses(accountId, food, 3, recent);
		addUses(accountId, fuel, 1, recent);
		addUses(accountId, old, 5, "2000-01-01");
		addUses(accountId, salary, 6, recent);

		expect(await getFrequentCategoryIds(6)).toEqual([food, fuel]);
		expect(await getFrequentCategoryIds(1)).toEqual([food]);
	});
});
