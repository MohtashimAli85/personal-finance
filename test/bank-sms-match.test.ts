import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let sync: typeof import("@/lib/bank-sms-sync");
let senders: typeof import("@/lib/mail/bank-sender-config");
let startingCategory: string;
let hashEmailId: typeof import("@/lib/email-hash").hashEmailId;

const SENDER = "HBL";
const DEBIT_500 = "PKR 500.00 debited from A/C **1234 on 18-Dec-26";
const CREDIT_500 =
	"Your account has been credited with Rs. 500.00 on 18/12/2026.";

const sms = (id: string, body: string, time = "2026-12-18T10:00:00.000Z") => ({
	id,
	address: SENDER,
	body,
	date: Date.parse(time),
});

beforeAll(async () => {
	ctx = await createTestDb();
	sync = await import("@/lib/bank-sms-sync");
	({ hashEmailId } = await import("@/lib/email-hash"));
	senders = await import("@/lib/mail/bank-sender-config");
	const { STARTING_BALANCE_CATEGORY } = await import("@/lib/starting-balance");
	startingCategory = randomUUID();
	ctx.db
		.insert(ctx.schema.categories)
		.values({ id: startingCategory, name: STARTING_BALANCE_CATEGORY })
		.run();
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.gmail_messages).run();
	await ctx.db.delete(ctx.schema.rejected_bank_imports).run();
	await ctx.db.delete(ctx.schema.bank_sender_configs).run();
	await ctx.db.delete(ctx.schema.accounts).run();
});

const makeAccount = () =>
	ctx.makeAccount({ name: "Bank", created_at: "2000-01-01 00:00:00" });

const linkSender = (accountId = makeAccount()) =>
	senders.addBankSenderConfig(SENDER, { accountId });

const addRow = (values: Partial<typeof ctx.schema.transactions.$inferInsert>) =>
	ctx.db
		.insert(ctx.schema.transactions)
		.values({ id: randomUUID(), date: "2026-12-18", ...values })
		.run();

const rows = () => ctx.db.select().from(ctx.schema.transactions).all();

describe("SMS bank sync against existing transactions", () => {
	it("absorbs a manual row typed for the same purchase", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, notes: "Groceries" });

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 0, alreadyRecorded: 1 });
		const all = await rows();
		expect(all).toHaveLength(1);
		expect(all[0].notes).toBe("Groceries");
		const [row] = all;
		expect(row.source).toBe("manual");
		expect(row.external_hash).not.toBeNull();
	});

	it("absorbs a row already imported from the bank email", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({
			account_id: accountId,
			payment: 50000,
			source: "email",
			status: "pending",
			notes: "FOODPANDA",
			external_hash: await hashEmailId("email-msg-1"),
		});

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 0, alreadyRecorded: 1 });
		const [row] = await rows();
		expect(row.status).toBe("pending");
		expect(row.external_hash).toBe(await hashEmailId("email-msg-1"));
	});

	it("imports exactly one of two same-day purchases when one was typed", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, notes: "Typed" });

		const result = await sync.syncSmsTransactions([
			sms("1", DEBIT_500, "2026-12-18T10:00:00.000Z"),
			sms("2", DEBIT_500, "2026-12-18T15:00:00.000Z"),
		]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 1 });
		const all = await rows();
		expect(all).toHaveLength(2);
		expect(all.filter((row) => row.status === "pending")).toHaveLength(1);
	});

	it("stays idempotent when the same messages are read on a later sync", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000 });
		const messages = [
			sms("1", DEBIT_500, "2026-12-18T10:00:00.000Z"),
			sms("2", DEBIT_500, "2026-12-18T15:00:00.000Z"),
		];
		await sync.syncSmsTransactions(messages);

		const again = await sync.syncSmsTransactions(messages);

		expect(again).toMatchObject({
			inserted: 0,
			alreadyRecorded: 1,
			skipped: 1,
		});
		expect(await rows()).toHaveLength(2);
	});

	it("does not let an old absorbed row take a new same-day purchase", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000 });
		const first = [sms("1", DEBIT_500, "2026-12-18T10:00:00.000Z")];
		await sync.syncSmsTransactions(first);

		const result = await sync.syncSmsTransactions([
			...first,
			sms("3", DEBIT_500, "2026-12-18T20:00:00.000Z"),
		]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 1 });
		expect(await rows()).toHaveLength(2);
	});

	it("imports when the existing row is outside one day", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, date: "2026-12-16" });

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
	});

	it("absorbs a row one day either side of the message", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, date: "2026-12-19" });

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 0, alreadyRecorded: 1 });
	});

	it("picks the closest-dated row when several match", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, date: "2026-12-17" });
		addRow({ account_id: accountId, payment: 50000, date: "2026-12-18" });

		await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		const byDate = Object.fromEntries(
			(await rows()).map((row) => [row.date, row.external_hash]),
		);
		expect(byDate["2026-12-18"]).not.toBeNull();
		expect(byDate["2026-12-17"]).toBeNull();
	});

	it("imports an opposite-direction message", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000 });

		const result = await sync.syncSmsTransactions([sms("1", CREDIT_500)]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
	});

	it("imports when the matching row is in another account", async () => {
		await linkSender(makeAccount());
		addRow({
			account_id: ctx.makeAccount({ name: "Savings" }),
			payment: 50000,
		});

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
	});

	it("counts a transfer leg of the same amount as recorded", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({
			account_id: accountId,
			deposit: 50000,
			transfer_id: randomUUID(),
		});

		const result = await sync.syncSmsTransactions([sms("1", CREDIT_500)]);

		expect(result).toMatchObject({ inserted: 0, alreadyRecorded: 1 });
	});

	it("never absorbs a starting balance row", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({
			account_id: accountId,
			payment: 50000,
			category_id: startingCategory,
		});

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
	});

	it("never absorbs a deleted row", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 50000, deleted_at: 1 });

		const result = await sync.syncSmsTransactions([sms("1", DEBIT_500)]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
	});

	it("never lets one SMS-imported row absorb a second SMS", async () => {
		await linkSender(makeAccount());

		await sync.syncSmsTransactions([sms("1", DEBIT_500)]);
		const result = await sync.syncSmsTransactions([
			sms("1", DEBIT_500),
			sms("2", DEBIT_500, "2026-12-18T15:00:00.000Z"),
		]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 0 });
		expect(await rows()).toHaveLength(2);
	});

	it("applies the same rule to a bank fee row", async () => {
		const accountId = makeAccount();
		await linkSender(accountId);
		addRow({ account_id: accountId, payment: 500, date: "2026-12-21" });

		const result = await sync.syncSmsTransactions([
			sms(
				"1",
				"PKR 5,700.00 sent to SARA AHMED EASYPAISA-TELENOR-xxxBANK from your A/C xxx9876 on 21-Dec-26 at 14:19 Fee: Rs.5.00 TID:123456",
				"2026-12-21T14:19:00.000Z",
			),
		]);

		expect(result).toMatchObject({ inserted: 1, alreadyRecorded: 1 });
	});
});
