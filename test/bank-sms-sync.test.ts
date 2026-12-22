import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { FIXTURES } from "@/lib/bank-parsers/fixtures";
import type {
	BankEmail,
	ParsedBankTransaction,
} from "@/lib/bank-parsers/types";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let extractorReady = false;
const fakeExtract = vi.fn(
	async (email: BankEmail): Promise<ParsedBankTransaction | null> => {
		const match = email.body.match(/PKR ([\d,]+\.\d{2}) debited .* at (\w+)/);
		if (!match) return null;
		return {
			amount: Number(match[1].replace(/,/g, "")),
			date: "2026-12-18T12:00:00.000Z",
			type: "expense",
			description: match[2],
		};
	},
);
vi.mock("@/lib/bank-ai-extractor", () => ({
	hasBankExtractor: async () => extractorReady,
	chooseExtractor: async () =>
		extractorReady ? { extract: fakeExtract, concurrency: 2 } : null,
}));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let actions: typeof import("@/app/actions/bank/sms-sync");
let senders: typeof import("@/lib/mail/bank-sender-config");

const SENDER = "HBL";
const DEBIT = "PKR 1,500.00 debited from A/C **1234 at FOODPANDA on 18-Dec-26";
const OTP = "Your OTP is 448812 for a PKR 1,500.00 login. Do not share it.";
const REGEX_READABLE = FIXTURES.find(
	(f) => f.name === "bank: instant transfer out",
)?.email.body;
if (!REGEX_READABLE) throw new Error("missing bank transfer fixture");

const sms = (id: string, address: string, body: string) => ({
	id,
	address,
	body,
	date: Date.parse("2026-12-18T10:00:00.000Z"),
});

beforeAll(async () => {
	ctx = await createTestDb();
	actions = await import("@/app/actions/bank/sms-sync");
	senders = await import("@/lib/mail/bank-sender-config");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.gmail_messages).run();
	await ctx.db.delete(ctx.schema.rejected_bank_imports).run();
	await ctx.db.delete(ctx.schema.bank_sender_configs).run();
	await ctx.db.delete(ctx.schema.accounts).run();
	extractorReady = true;
	fakeExtract.mockClear();
});

const linkSender = () =>
	senders.addBankSenderConfig(SENDER, {
		accountId: ctx.makeAccount({
			name: "Bank",
			created_at: "2000-01-01 00:00:00",
		}),
	});

const storedSms = () =>
	ctx.db
		.select()
		.from(ctx.schema.gmail_messages)
		.all()
		.filter((row) => row.id.startsWith("sms:"));

describe("SMS bank sync", () => {
	it("refuses to run without a bank sender", async () => {
		await expect(
			actions.syncSmsTransactions({ messages: [sms("1", SENDER, DEBIT)] }),
		).resolves.toEqual({
			success: false,
			message: "No bank sender added yet. Add your bank's SMS sender below.",
		});
	});

	it("never stores SMS from senders that are not configured", async () => {
		await linkSender();

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", "SPAMCO", DEBIT)],
		});

		expect(result.success).toBe(true);
		expect(storedSms()).toHaveLength(0);
		expect(
			await ctx.db.select().from(ctx.schema.transactions).all(),
		).toHaveLength(0);
	});

	it("stores a bank fee as its own row and titles unnamed SMS by sender", async () => {
		await linkSender();

		const result = await actions.syncSmsTransactions({
			messages: [
				sms(
					"1",
					SENDER,
					"PKR 5,700.00 sent to SARA AHMED EASYPAISA-TELENOR-xxxBANK from your A/C xxx9876 on 21-Dec-26 at 14:19 Fee: Rs.5.00 TID:123456",
				),
				sms("2", SENDER, "PKR 500.00 debited from A/C **1234 on 18-Dec-26"),
			],
		});

		expect(result.payload).toMatchObject({ inserted: 3, failedToParse: 0 });
		const rows = await ctx.db.select().from(ctx.schema.transactions).all();
		expect(rows.map((row) => [row.payment, row.notes]).sort()).toEqual(
			[
				[50000, "HBL"],
				[500, "Bank fee"],
				[570000, "SARA AHMED"],
			].sort(),
		);
	});

	it("turns a matched SMS into one pending transaction", async () => {
		await linkSender();

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", SENDER, DEBIT)],
		});

		expect(result).toEqual({
			success: true,
			payload: {
				inserted: 1,
				skipped: 0,
				failedToParse: 0,
				beforeStart: 0,
				alreadyRecorded: 0,
			},
		});
		const [tx] = await ctx.db.select().from(ctx.schema.transactions).all();
		expect(tx.payment).toBe(150000);
		expect(tx.date).toBe("2026-12-18");
		expect(tx.notes).toBe("FOODPANDA");
		expect(tx.source).toBe("email");
		expect(tx.status).toBe("pending");
	});

	it("does not duplicate transactions when run again", async () => {
		await linkSender();
		const messages = [sms("1", SENDER, DEBIT)];
		await actions.syncSmsTransactions({ messages });

		const again = await actions.syncSmsTransactions({ messages });

		expect(again).toEqual({
			success: true,
			payload: {
				inserted: 0,
				skipped: 1,
				failedToParse: 0,
				beforeStart: 0,
				alreadyRecorded: 0,
			},
		});
		expect(
			await ctx.db.select().from(ctx.schema.transactions).all(),
		).toHaveLength(1);
	});

	it("leaves SMS the regex misses for the background AI pass", async () => {
		await linkSender();
		const body = "PKR 900.00 debited from card at ZONG. Your OTP is 4488";

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", SENDER, body)],
		});

		expect(result).toEqual({
			success: true,
			payload: {
				inserted: 0,
				skipped: 0,
				failedToParse: 0,
				beforeStart: 0,
				alreadyRecorded: 0,
			},
		});
		expect(fakeExtract).not.toHaveBeenCalled();

		const refine = await import("@/lib/bank-ai-refine");
		await refine.refineBankTransactions();
		const [tx] = await ctx.db.select().from(ctx.schema.transactions).all();
		expect(tx.payment).toBe(90000);
		expect(tx.notes).toBe("ZONG");
		expect(tx.status).toBe("pending");
	});

	it("falls back to the regex parsers without AI", async () => {
		extractorReady = false;
		await linkSender();

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", SENDER, REGEX_READABLE), sms("2", SENDER, OTP)],
		});

		expect(result).toEqual({
			success: true,
			payload: {
				inserted: 1,
				skipped: 0,
				failedToParse: 0,
				beforeStart: 0,
				alreadyRecorded: 0,
			},
		});
		expect(fakeExtract).not.toHaveBeenCalled();
		const [tx] = await ctx.db.select().from(ctx.schema.transactions).all();
		expect(tx.payment).toBe(64000);
		expect(tx.notes).toBe("K.SPORTS");
	});

	it("reports only unreadable transaction messages dated on or after the account start", async () => {
		await senders.addBankSenderConfig(SENDER, {
			accountId: ctx.makeAccount({
				name: "Bank",
				created_at: "2026-12-19 00:00:00",
			}),
		});
		const UNREADABLE = "PKR 1,200.00 paid to ALI KHAN on 18-Dec-26";
		const at = (id: string, body: string, date: string) => ({
			id,
			address: SENDER,
			body,
			date: Date.parse(date),
		});

		const result = await actions.syncSmsTransactions({
			messages: [
				at("1", UNREADABLE, "2026-12-18T10:00:00.000Z"),
				at("2", UNREADABLE, "2026-12-20T10:00:00.000Z"),
				at("3", OTP, "2026-12-20T10:00:00.000Z"),
			],
		});

		expect(result.payload).toMatchObject({
			inserted: 0,
			failedToParse: 1,
			beforeStart: 0,
		});
	});
});
