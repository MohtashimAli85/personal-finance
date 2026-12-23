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
