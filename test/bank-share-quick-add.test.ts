import { eq } from "drizzle-orm";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { toDateKey } from "@/lib/date";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let add: typeof import("@/lib/quick-add/add");
let starter: typeof import("@/lib/starter-budget");

const NO_PAYMENT =
	"Couldn't find a payment in this message. Type it instead, like “3000 fast food”.";

const DEBIT =
	"PKR 3,000.00 debited from A/C xxx9876 at FAST FOOD SHOP on 10-Dec-26 at 08:00 TID:123456 UAN 111222333";
const CREDIT =
	"PKR 15,000.00 credited to A/C xxx9876 from ACME TELECOM on 12-Dec-26 at 09:00 TID:123456";
const MULTI_LINE = [
	"ACME TELECOM alert",
	"Account: xxx9876",
	"Merchant: CITY MART",
	"Amount: PKR 1,250.00 debited",
	"Date: 14-Dec-26 10:30",
	"Balance: PKR 8,000.00",
	"Transaction ID: 123456",
].join("\n");
const WITH_FEE =
	"PKR 2,500.00 debited from A/C xxx9876 at FAST FOOD SHOP on 10-Dec-26 at 08:00 Fee: Rs.20.00 TID:123456 UAN 111222333";
const NO_DATE =
	"PKR 1,000.00 debited from your A/C xxx9876 at FAST FOOD SHOP. TID:123456";
const OTP =
	"Your OTP is 123456 for PKR 3,000.00 payment to FAST FOOD SHOP from your A/C xxx9876. Do not share it with anyone.";
const PROMO =
	"Get 500 cashback on your first payment, offer valid till 31-Dec-26. Use code SAVE500 at CITY MART.";

const categoryIdNamed = async (name: string) =>
	(
		await ctx.db
			.select({ id: ctx.schema.categories.id })
			.from(ctx.schema.categories)
			.where(eq(ctx.schema.categories.name, name))
			.get()
	)?.id;

const transactionById = (id: string) =>
	ctx.db
		.select()
		.from(ctx.schema.transactions)
		.where(eq(ctx.schema.transactions.id, id))
		.get();

const noAi = async () => null;

beforeAll(async () => {
	ctx = await createTestDb();
	add = await import("@/lib/quick-add/add");
	starter = await import("@/lib/starter-budget");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	const { accounts, categories, category_group, transactions, app_settings } =
		ctx.schema;
	await ctx.db.delete(transactions).run();
	await ctx.db.delete(app_settings).run();
	await ctx.db.delete(accounts).run();
	await ctx.db.delete(categories).run();
	await ctx.db
		.delete(category_group)
		.where(eq(category_group.is_income, false))
		.run();
	ctx.makeAccount({ name: "Cash" });
});

describe("bank message quick add", () => {
	it("drafts one debit with amount, date, payee and expense direction", async () => {
		const drafts = await add.draftQuickAdd(DEBIT, {
			bankMessage: true,
			pickCategory: noAi,
		});
		expect(drafts).toHaveLength(1);
		expect(drafts[0]).toMatchObject({
			amount: 300000,
			date: "2026-12-10",
			notes: "FAST FOOD SHOP",
			income: false,
			bankMessage: true,
		});
	});

	it("drafts a credit as income and saves it as a deposit", async () => {
		await starter.createStarterBudget("pk");
		const [draft] = await add.draftQuickAdd(CREDIT, {
			bankMessage: true,
			pickCategory: noAi,
		});
		expect(draft).toMatchObject({
			amount: 1500000,
			date: "2026-12-12",
			notes: "ACME TELECOM",
			income: true,
		});
		const { added } = await add.saveQuickAddEntries([
			{
				text: CREDIT,
				categoryId: (await categoryIdNamed("Groceries")) ?? null,
				learn: false,
				bankMessage: true,
			},
		]);
		expect(added[0]?.deposit).toBe(true);
		const row = transactionById(added[0]?.id ?? "");
		expect(row?.deposit).toBe(1500000);
		expect(row?.payment).toBeNull();
	});

	it("keeps a multi-line SMS as one draft", async () => {
		const drafts = await add.draftQuickAdd(MULTI_LINE, {
			bankMessage: true,
			pickCategory: noAi,
		});
		expect(drafts).toHaveLength(1);
		expect(drafts[0]).toMatchObject({
			amount: 125000,
			date: "2026-12-14",
			notes: "CITY MART",
			income: false,
		});
	});

	it("drafts a fee as a second draft in Bank charges and saves it as a payment", async () => {
		await starter.createStarterBudget("pk");
		const chargesId = await categoryIdNamed("Bank charges");
		const drafts = await add.draftQuickAdd(WITH_FEE, {
			bankMessage: true,
			pickCategory: noAi,
		});
		expect(drafts).toHaveLength(2);
		const [main, fee] = drafts;
		expect(fee).toMatchObject({
			amount: 2000,
			date: "2026-12-10",
			notes: "Bank fee",
			categoryName: "Bank charges",
			categoryId: chargesId,
			bankFee: true,
			income: false,
		});
		expect(main?.amount).toBe(250000);

		const { added } = await add.saveQuickAddEntries([
			{
				text: WITH_FEE,
				categoryId: chargesId ?? null,
				learn: false,
				bankMessage: true,
				bankFee: true,
				date: fee?.date,
			},
		]);
		const row = transactionById(added[0]?.id ?? "");
		expect(row?.payment).toBe(2000);
		expect(row?.deposit).toBeNull();
		expect(row?.date).toBe("2026-12-10");
		expect(row?.notes).toBe("Bank fee");
	});

	it("rejects an OTP message", async () => {
		await expect(
			add.draftQuickAdd(OTP, { bankMessage: true, pickCategory: noAi }),
		).rejects.toThrow(NO_PAYMENT);
	});

	it("rejects a promo message", async () => {
		await expect(
			add.draftQuickAdd(PROMO, { bankMessage: true, pickCategory: noAi }),
		).rejects.toThrow(NO_PAYMENT);
	});

	it("uses today's local day when the SMS has no date", async () => {
		const [draft] = await add.draftQuickAdd(NO_DATE, {
			bankMessage: true,
			today: new Date(2026, 11, 23, 0, 30),
			pickCategory: noAi,
		});
		expect(draft?.date).toBe("2026-12-23");
	});

	it("saves a credit as a deposit even when the category is an expense category", async () => {
		await starter.createStarterBudget("pk");
		const groceries = await categoryIdNamed("Groceries");
		const { added } = await add.saveQuickAddEntries([
			{
				text: CREDIT,
				categoryId: groceries ?? null,
				learn: false,
				bankMessage: true,
			},
		]);
		expect(added[0]?.deposit).toBe(true);
		const row = transactionById(added[0]?.id ?? "");
		expect(row?.deposit).toBe(1500000);
		expect(row?.payment).toBeNull();
	});

	it("sends only the amount and payee to pickCategory", async () => {
		await starter.createStarterBudget("pk");
		const pickCategory = vi.fn(noAi);
		await add.draftQuickAdd(MULTI_LINE, { bankMessage: true, pickCategory });
		expect(pickCategory).toHaveBeenCalledTimes(1);
		const [text] = pickCategory.mock.calls[0] as unknown as [string];
		expect(text).toBe("1250 CITY MART");
		expect(text).not.toMatch(/xxx|9876|Dec|OTP|Balance|123456/);
	});

	it("categorises the next SMS from a learned payee without AI", async () => {
		await starter.createStarterBudget("pk");
		const groceries = await categoryIdNamed("Groceries");
		await add.saveQuickAddEntries([
			{
				text: DEBIT.replace("FAST FOOD SHOP", "CITY MART"),
				categoryId: groceries ?? null,
				learn: true,
				bankMessage: true,
			},
		]);
		const pickCategory = vi.fn(noAi);
		const [draft] = await add.draftQuickAdd(
			DEBIT.replace("FAST FOOD SHOP", "CITY MART").replace(
				"10-Dec-26",
				"11-Dec-26",
			),
			{ bankMessage: true, pickCategory },
		);
		expect(draft?.categoryId).toBe(groceries);
		expect(draft?.categoryName).toBe("Groceries");
		expect(pickCategory).not.toHaveBeenCalled();
	});

	it.each([
		[
			"You have received Rs. 500.00 from ALI KHAN. Trx ID 123456789.",
			50000,
			"ALI KHAN",
			true,
		],
		[
			"Rs. 1,000.00 sent to SARA AHMED via JazzCash on 14-Dec-2026. TID 998877",
			100000,
			"SARA AHMED",
			false,
		],
	])("reads a wallet message without a banking word: %s", async (message, amount, notes, income) => {
		const [draft] = await add.draftQuickAdd(message, {
			bankMessage: true,
			pickCategory: noAi,
		});
		expect(draft).toMatchObject({ amount, notes, income });
	});

	it.each([
		"Your OTP is 445566 for Rs. 500.00 sent to ALI KHAN. Do not share it.",
		"Your electricity bill of Rs. 4,350 is due on 28-Dec-26. If already paid, ignore.",
		"Your bill of Rs. 2,000 has been generated. Make the payment before the month ends.",
		"Your payment of Rs. 750 to CITY MART was declined.",
		"Rs. 750 sent to CITY MART failed. Please try again.",
		"Get 50% off your first order when you send Rs. 500. Offer valid till Friday.",
		"Cashback up to Rs. 300 on bills paid this week.",
	])("still rejects a message that moved no money: %s", async (message) => {
		await expect(
			add.draftQuickAdd(message, { bankMessage: true, pickCategory: noAi }),
		).rejects.toThrow(NO_PAYMENT);
	});

	it("keeps the banking word rule for automatic import", async () => {
		const { parseBankEmail } = await import("@/lib/bank-parsers");
		const body = "You have received Rs. 500.00 from ALI KHAN.";
		expect(
			parseBankEmail({ from: null, subject: null, body }).transaction,
		).toBeNull();
	});

	it("sends at most 60 payee characters to AI", async () => {
		await starter.createStarterBudget("pk");
		const pickCategory = vi.fn(noAi);
		const [draft] = await add.draftQuickAdd(
			`PKR 3,000.00 debited from A/C xxx9876 Description: ${"long words ".repeat(12)}`,
			{ bankMessage: true, pickCategory },
		);
		const [text] = pickCategory.mock.calls[0] as unknown as [string];
		expect(text).toBe(`3000 ${draft?.notes?.slice(0, 60)}`);
		expect(text.length).toBe(65);
	});

	it("marks a draft that is already saved, until that row is deleted", async () => {
		await starter.createStarterBudget("pk");
		const draftFlags = async () =>
			(
				await add.draftQuickAdd(WITH_FEE, {
					bankMessage: true,
					pickCategory: noAi,
				})
			).map((draft) => draft.alreadyAdded);
		expect(await draftFlags()).toEqual([false, false]);

		ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: "imported",
				payment: 250000,
				date: "2026-12-10",
				notes: "FAST FOOD SHOP",
				source: "email",
				status: "pending",
			})
			.run();
		expect(await draftFlags()).toEqual([true, false]);

		ctx.db
			.update(ctx.schema.transactions)
			.set({ deleted_at: 1 })
			.where(eq(ctx.schema.transactions.id, "imported"))
			.run();
		expect(await draftFlags()).toEqual([false, false]);
	});

	const SECOND =
		"PKR 450.00 debited from A/C xxx9876 at CITY MART on 11-Dec-26 at 09:00 TID:223456 UAN 111222333";
	const draftBank = (text: string) =>
		add.draftQuickAdd(text, { bankMessage: true, pickCategory: noAi });

	it.each([
		["\n"],
		["\n\n"],
		["\r\n"],
	])("reads 3 pasted messages joined by %j", async (joiner) => {
		const drafts = await draftBank([DEBIT, SECOND, CREDIT].join(joiner));
		expect(drafts.map((draft) => draft.text)).toEqual([DEBIT, SECOND, CREDIT]);
		expect(drafts.map((draft) => draft.amount)).toEqual([
			300000, 45000, 1500000,
		]);
		expect(drafts[0]?.skipped).toBe(0);
	});

	it("reads a multi-line message next to a one-line one", async () => {
		const drafts = await draftBank(`${MULTI_LINE}\n\n${DEBIT}`);
		expect(drafts.map((draft) => draft.text)).toEqual([MULTI_LINE, DEBIT]);
	});

	it.each([
		["\n"],
		["\n\n"],
	])("skips and counts a login code between payments joined by %j", async (joiner) => {
		const drafts = await draftBank([DEBIT, OTP, CREDIT].join(joiner));
		expect(drafts.map((draft) => draft.text)).toEqual([DEBIT, CREDIT]);
		expect(drafts.map((draft) => draft.skipped)).toEqual([1, 1]);
	});

	it("counts a skipped line when only one payment is left", async () => {
		const drafts = await draftBank(`${OTP}\n${DEBIT}`);
		expect(drafts).toHaveLength(1);
		expect(drafts[0]).toMatchObject({ text: DEBIT, skipped: 1 });
	});

	const UNREADABLE = "Payment of Rs. 750 to CITY MART";

	it.each([
		["\n"],
		["\n\n"],
	])("counts an unreadable payment after a readable one joined by %j", async (joiner) => {
		const drafts = await draftBank(`${DEBIT}${joiner}${UNREADABLE}`);
		expect(drafts).toHaveLength(1);
		expect(drafts[0]).toMatchObject({ amount: 300000, skipped: 1 });
	});

	it.each([
		["\n"],
		["\n\n"],
	])("does not count fee and balance lines joined by %j", async (joiner) => {
		const message = [
			"PKR 1,250.00 debited from A/C xxx9876",
			"Fee: Rs. 5.00",
			"Available balance: PKR 2,000",
		].join(joiner);
		const drafts = await draftBank(message);
		expect(drafts.filter((draft) => !draft.bankFee)).toHaveLength(1);
		expect(drafts[0]?.skipped).toBe(0);
	});

	const PAID = "PKR 900.00 paid to CITY MART. TID:123456";
	const BILL =
		"[NetCo] Dear ALI, Your bill for the month has been generated. Bill amount PKR 2,500/- Due Date is 28-Dec-2026.";

	it.each([
		[PAID, "\n", BILL],
		[PAID, "\n\n", BILL],
		[BILL, "\n", PAID],
		[BILL, "\n\n", PAID],
	])("takes nothing from a neighbour that is no payment: %#", async (first, joiner, second) => {
		const alone = await draftBank(PAID);
		const drafts = await draftBank(`${first}${joiner}${second}`);
		expect(drafts).toEqual([{ ...alone[0], skipped: 1 }]);
		expect(drafts[0]).toMatchObject({
			amount: 90000,
			date: toDateKey(new Date()),
			notes: "CITY MART.",
		});
	});

	it("keeps the fee and balance lines with their payment", async () => {
		const drafts = await draftBank(
			"PKR 900.00 paid to CITY MART\nFee: Rs. 5.00\nAvailable balance: PKR 2,000",
		);
		expect(drafts.map((draft) => [draft.amount, !!draft.bankFee])).toEqual([
			[90000, false],
			[500, true],
		]);
		expect(drafts[0]?.skipped).toBe(0);
	});

	it("never reads a balance line above a payment as its amount", async () => {
		const drafts = await draftBank(`Avl bal: PKR 2,000\n${PAID}`);
		expect(drafts).toHaveLength(1);
		expect(drafts[0]).toMatchObject({ amount: 90000, skipped: 0 });
	});

	it("keeps each fee right after its payment", async () => {
		const drafts = await draftBank([WITH_FEE, SECOND, CREDIT].join("\n"));
		expect(drafts.map((draft) => [draft.text, !!draft.bankFee])).toEqual([
			[WITH_FEE, false],
			[WITH_FEE, true],
			[SECOND, false],
			[CREDIT, false],
		]);
	});

	it("marks a fee as added only when its payment is added", async () => {
		ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: "old-fee",
				payment: 2000,
				date: "2026-12-10",
				notes: "Bank fee",
				source: "manual",
				status: "cleared",
			})
			.run();
		const drafts = await draftBank(WITH_FEE);
		expect(drafts.map((draft) => draft.alreadyAdded)).toEqual([false, false]);
	});

	it("saves 3 pasted messages with their amounts, dates, payees and directions", async () => {
		await starter.createStarterBudget("pk");
		const categoryId = (await categoryIdNamed("Groceries")) ?? null;
		const drafts = await draftBank([DEBIT, SECOND, CREDIT].join("\n"));
		const { added, failed } = await add.saveQuickAddEntries(
			drafts.map((draft) => ({
				text: draft.text,
				categoryId,
				accountId: draft.accountId,
				amount: draft.amount,
				date: draft.date,
				learn: false,
				bankMessage: true,
			})),
		);
		expect(failed).toEqual([]);
		expect(
			added.map(({ id }) => {
				const row = transactionById(id);
				return [row?.payment, row?.deposit, row?.date, row?.notes];
			}),
		).toEqual([
			[300000, null, "2026-12-10", "FAST FOOD SHOP"],
			[45000, null, "2026-12-11", "CITY MART"],
			[null, 1500000, "2026-12-12", "ACME TELECOM"],
		]);
	});

	it.each([
		["3000 salary", "Salary", true],
		["3000 received groceries", "Groceries", true],
		["3000 groceries", "Groceries", false],
	])("previews the direction it saves for %s", async (text, name, income) => {
		await starter.createStarterBudget("pk");
		const [draft] = await add.draftQuickAdd(text, { pickCategory: noAi });
		expect(draft).toMatchObject({ categoryName: name, income });
		const { added } = await add.saveQuickAddEntries([
			{ text, categoryId: draft?.categoryId ?? null, learn: false },
		]);
		expect(added[0]?.deposit).toBe(income);
	});

	it("saves the amount entered for a typed line that had none", async () => {
		await starter.createStarterBudget("pk");
		const [draft] = await add.draftQuickAdd("groceries", {
			pickCategory: noAi,
		});
		expect(draft?.amount).toBeNull();
		const { added } = await add.saveQuickAddEntries([
			{
				text: "groceries",
				categoryId: (await categoryIdNamed("Groceries")) ?? null,
				amount: 700,
				learn: false,
			},
		]);
		expect(added[0]?.amount).toBe(700);
	});

	it("keeps typed quick add unchanged", async () => {
		await starter.createStarterBudget("pk");
		const drafts = await add.draftQuickAdd("3000 groceries\n500 petrol", {
			pickCategory: noAi,
		});
		expect(drafts).toHaveLength(2);
		for (const draft of drafts) expect(draft.bankMessage).toBeUndefined();
		expect(drafts[0]?.amount).toBe(300000);
		expect(drafts[0]?.categoryName).toBe("Groceries");
	});
});
