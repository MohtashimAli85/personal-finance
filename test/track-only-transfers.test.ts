import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let budget: typeof import("@/lib/budget");
let accounts: typeof import("@/lib/account-mutations");
let writes: typeof import("@/lib/transaction-mutations");
let amounts: typeof import("@/lib/budget-mutations");
let actions: typeof import("@/app/actions/transaction/mutations");
let reads: typeof import("@/lib/transaction");
let dashboard: typeof import("@/lib/dashboard");
let summary: typeof import("@/lib/summary");
let date: typeof import("@/lib/date");
let month: string;
let lastMonth: string;
let firstMonth: string;
let today: string;
let food: string;
let fund: string;

beforeAll(async () => {
	ctx = await createTestDb();
	budget = await import("@/lib/budget");
	accounts = await import("@/lib/account-mutations");
	writes = await import("@/lib/transaction-mutations");
	amounts = await import("@/lib/budget-mutations");
	actions = await import("@/app/actions/transaction/mutations");
	reads = await import("@/lib/transaction");
	dashboard = await import("@/lib/dashboard");
	summary = await import("@/lib/summary");
	date = await import("@/lib/date");
	month = date.getMonthKey();
	lastMonth = date.prevMonthKey(month);
	firstMonth = date.prevMonthKey(lastMonth);
	today = date.toDateKey(new Date());
	const groupId = randomUUID();
	food = randomUUID();
	fund = randomUUID();
	await ctx.db
		.insert(ctx.schema.category_group)
		.values({ id: groupId, name: "Transfer Test" })
		.run();
	await ctx.db
		.insert(ctx.schema.categories)
		.values([
			{ id: food, name: "Food Test", group_id: groupId },
			{ id: fund, name: "Fund Test", group_id: groupId },
		])
		.run();
});

beforeEach(async () => {
	const { db, schema } = ctx;
	await db.delete(schema.transactions).run();
	await db.delete(schema.monthly_budgets).run();
	await db.delete(schema.budget_months).run();
	await db.delete(schema.accounts).run();
});

const create = (name: string, startingBalance: number, offBudget: boolean) =>
	accounts.createAccountRecord({ name, startingBalance, offBudget });

const transfer = (
	fromAccountId: string,
	toAccountId: string,
	amount: number,
	extra: { categoryId?: string; date?: string } = {},
) =>
	writes.createTransferRecord({
		fromAccountId,
		toAccountId,
		amount,
		date: today,
		...extra,
	});

const view = (m = month) => budget.computeBudgetView(m);

const row = (v: BudgetView, id: string) =>
	v.groups.flatMap((g) => g.categories).find((c) => c.id === id);

const legs = async () =>
	await ctx.db
		.select()
		.from(ctx.schema.transactions)
		.where(sql`${ctx.schema.transactions.transfer_id} is not null`)
		.all();

const legOf = async (accountId: string) => {
	const leg = (await legs()).find((l) => l.account_id === accountId);
	if (!leg) throw new Error("missing leg");
	return leg;
};

/** Money in budget accounts = Left to plan + held + category balances, plus
 * what was spent or received without a category. */
async function expectInvariant() {
	for (const m of [firstMonth, lastMonth, month]) {
		const [money] = await ctx.db.all<[number] | { n: number }>(
			sql`select coalesce(sum(coalesce(t.deposit,0) - coalesce(t.payment,0)), 0) as n
				from transactions t join accounts a on a.id = t.account_id
				where a.account_type = 'on_budget' and t.date < ${date.getMonthRange(m).end}
				and not (t.status = 'pending' and t.source = 'email')`,
		);
		const current = await view(m);
		let uncategorized = 0;
		for (const earlier of date.monthsBetween(firstMonth, m)) {
			uncategorized += (await view(earlier)).uncategorizedActivity;
		}
		expect(
			current.toBudget + current.buffered + current.balance - uncategorized,
		).toBe(Array.isArray(money) ? money[0] : money.n);
	}
}

describe("transfers between budget and track-only accounts", () => {
	it("lowers Left to plan going out and raises it coming back", async () => {
		const bank = await create("Checking", 50_000_00, false);
		const savings = await create("Savings", 0, true);
		await transfer(bank, savings, 20_000_00);
		expect(await view()).toMatchObject({
			toBudget: 30_000_00,
			trackOnlyTransfers: -20_000_00,
		});
		await transfer(savings, bank, 5_000_00);
		expect((await view()).toBudget).toBe(35_000_00);
		await expectInvariant();
	});

	it("does nothing between two budget or two track-only accounts", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const cash = await create("Cash", 0, false);
		const savings = await create("Savings", 500_00, true);
		const gold = await create("Gold", 0, true);
		await transfer(bank, cash, 100_00);
		await transfer(savings, gold, 100_00);
		expect(await view()).toMatchObject({
			toBudget: 1_000_00,
			trackOnlyTransfers: 0,
		});
		await expectInvariant();
	});

	it("walks months that only have a transfer and carries them forward", async () => {
		const bank = await create("Checking", 0, false);
		const savings = await create("Savings", 900_00, true);
		await transfer(savings, bank, 400_00, { date: `${firstMonth}-03` });
		expect((await view()).fromLastMonth).toBe(400_00);
		const current = await view();
		expect(current.availableFunds + current.lastMonthOverspent).toBe(
			current.toBudget,
		);
		await expectInvariant();
	});

	it("takes it from a category instead, without counting as spending", async () => {
		const bank = await create("Checking", 50_000_00, false);
		const savings = await create("Savings", 0, true);
		await amounts.setBudgetedAmount(fund, month, 20_000_00);
		await transfer(bank, savings, 20_000_00, { categoryId: fund });

		const current = await view();
		expect(current.toBudget).toBe(30_000_00);
		expect(current.trackOnlyTransfers).toBe(0);
		expect(row(current, fund)).toMatchObject({
			balance: 0,
			spent: -20_000_00,
			moved: -20_000_00,
		});
		expect((await legOf(bank)).category_id).toBe(fund);
		expect((await legOf(savings)).category_id).toBeNull();
		expect(Math.abs(dashboard.getHouseSpend(current, []))).toBe(0);
		const { start, end } = date.getMonthRange(month);
		expect((await summary.getSummary(start, end)).expense).toBe(0);
		const history = await dashboard.getMonthlyHistory();
		expect(history.months.flatMap((m) => m.groups)).toEqual([]);
		expect((await reads.getTransactionTotals({ categoryId: fund })).count).toBe(
			1,
		);
		await expectInvariant();
	});

	it("stores a returning transfer's category on the budget leg", async () => {
		const bank = await create("Checking", 0, false);
		const savings = await create("Savings", 900_00, true);
		await transfer(savings, bank, 300_00, { categoryId: food });
		expect((await legOf(bank)).category_id).toBe(food);
		expect(row(await view(), food)?.balance).toBe(300_00);
		expect((await view()).toBudget).toBe(0);
		await expectInvariant();
	});

	it("rejects a category when the transfer does not cross", async () => {
		const bank = await create("Checking", 0, false);
		const cash = await create("Cash", 0, false);
		const result = await actions.createTransfer({
			fromAccountId: bank,
			toAccountId: cash,
			amount: 10,
			date: today,
			categoryId: food,
		});
		expect(result.success).toBe(false);
		expect(await legs()).toHaveLength(0);
		await transfer(bank, cash, 10_00);
		const edited = await actions.updateTransactionColumn({
			id: (await legOf(bank)).id,
			column: "category_id",
			value: food,
		});
		expect(edited.success).toBe(false);
		await writes.bulkUpdateTransactionCategory(
			(await legs()).map((l) => l.id),
			food,
		);
		expect((await legs()).map((l) => l.category_id)).toEqual([null, null]);
	});

	it("edits the category from either leg and clears it", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const savings = await create("Savings", 0, true);
		await transfer(bank, savings, 200_00);
		const trackLeg = await legOf(savings);

		await writes.updateTransactionRecord(trackLeg.id, { category_id: fund });
		expect((await legOf(bank)).category_id).toBe(fund);
		expect((await legOf(savings)).category_id).toBeNull();
		expect((await view()).toBudget).toBe(1_000_00);

		await writes.updateTransactionRecord(trackLeg.id, { category_id: null });
		expect((await legOf(bank)).category_id).toBeNull();
		expect((await view()).toBudget).toBe(800_00);

		await writes.bulkUpdateTransactionCategory(
			(await legs()).map((l) => l.id),
			food,
		);
		expect((await legOf(bank)).category_id).toBe(food);
		expect((await legOf(savings)).category_id).toBeNull();
		await expectInvariant();
	});

	it("clears or moves the category when an edit changes an account", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const cash = await create("Cash", 0, false);
		const savings = await create("Savings", 0, true);
		const gold = await create("Gold", 0, true);
		await transfer(bank, savings, 200_00, { categoryId: fund });
		const out = await legOf(bank);
		const into = await legOf(savings);

		await writes.updateTransactionRecord(into.id, { account_id: gold });
		expect((await legOf(bank)).category_id).toBe(fund);
		await writes.updateTransactionRecord(into.id, { account_id: cash });
		expect((await legs()).map((l) => l.category_id)).toEqual([null, null]);

		await writes.updateTransactionRecord(into.id, { account_id: savings });
		await writes.updateTransactionRecord(out.id, { category_id: fund });
		await writes.updateTransactionRecord(out.id, { account_id: gold });
		expect((await legs()).map((l) => l.category_id)).toEqual([null, null]);
		await expectInvariant();
	});

	it("restores both figures when the transfer is deleted", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const savings = await create("Savings", 0, true);
		await amounts.setBudgetedAmount(fund, month, 400_00);
		const before = await view();
		await transfer(bank, savings, 200_00, { categoryId: fund });
		await writes.deleteTransactionRecords([(await legOf(savings)).id]);
		expect(await view()).toEqual(before);
	});

	it("counts a leg whose partner account was deleted", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const cash = await create("Cash", 0, false);
		await transfer(bank, cash, 200_00);
		await accounts.deleteAccountRecord(cash);
		expect((await view()).toBudget).toBe(800_00);
		await expectInvariant();
	});

	it("moves the balance of a closed account across the budget", async () => {
		const bank = await create("Checking", 1_000_00, false);
		const savings = await create("Savings", 0, true);
		await accounts.archiveAccountRecord(bank, savings);
		expect((await view()).toBudget).toBe(0);
		await expectInvariant();
		const cash = await create("Cash", 0, false);
		await accounts.archiveAccountRecord(savings, cash);
		expect((await view()).toBudget).toBe(1_000_00);
		await expectInvariant();
	});

	it("keeps the money adding up over mixed months and type changes", async () => {
		for (let seed = 1; seed <= 4; seed++) {
			await ctx.db.delete(ctx.schema.transactions).run();
			await ctx.db.delete(ctx.schema.monthly_budgets).run();
			await ctx.db.delete(ctx.schema.budget_months).run();
			await ctx.db.delete(ctx.schema.accounts).run();
			let state = seed;
			const pick = <T>(items: T[]) => {
				state = (state * 48271) % 2147483647;
				return items[state % items.length];
			};
			const ids = [
				await create(`Bank ${seed}`, 0, false),
				await create(`Cash ${seed}`, 0, false),
				await create(`Savings ${seed}`, 0, true),
				await create(`Gold ${seed}`, 0, true),
			];
			const amount = () => pick([100_00, 250_00, 900_00]);
			const day = () => `${pick([firstMonth, lastMonth, month])}-01`;
			for (let step = 0; step < 24; step++) {
				const from = pick(ids);
				const to = pick(ids.filter((id) => id !== from));
				const kind = pick(["transfer", "transfer", "spend", "budget"]);
				if (kind === "transfer") {
					await transfer(from, to, amount(), { date: day() });
					if (pick([true, false])) {
						await writes.bulkUpdateTransactionCategory(
							(await legs()).map((l) => l.id),
							pick([food, fund]),
						);
					}
				} else if (kind === "spend") {
					await writes.createTransactionRecord({
						account_id: from,
						category_id: pick([food, fund, null]),
						payment: amount(),
						date: day(),
					});
				} else {
					await amounts.setBudgetedAmount(
						pick([food, fund]),
						pick([firstMonth, lastMonth, month]),
						amount(),
					);
				}
			}
			await amounts.holdForNextMonth(month, 50_00);
			await expectInvariant();
			const before = await view();
			for (const id of ids) {
				const account = await ctx.db
					.select()
					.from(ctx.schema.accounts)
					.where(eq(ctx.schema.accounts.id, id))
					.get();
				const type = account?.account_type ?? "on_budget";
				await accounts.setAccountTypeRecord(
					id,
					type === "on_budget" ? "off_budget" : "on_budget",
				);
				await expectInvariant();
				await accounts.setAccountTypeRecord(id, type);
				expect(await view()).toEqual(before);
			}
		}
	}, 60_000);
});
