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
let actions: typeof import("@/app/actions/bank/sms-sync");
let senders: typeof import("@/lib/mail/bank-sender-config");
let accountMutations: typeof import("@/lib/account-mutations");
let bankImport: typeof import("@/lib/bank-import");

const SENDER = "HBL";
const GMAIL_SENDER = "alerts@examplebank.com";
const OLD = "PKR 1,500.00 debited from A/C **1234 at FOODPANDA on 10-Dec-26";
const NEW = "PKR 700.00 debited from A/C **1234 at KFC on 21-Dec-26";

const sms = (id: string, body: string) => ({
	id,
	address: SENDER,
	body,
	date: Date.parse("2026-12-21T10:00:00.000Z"),
});

beforeAll(async () => {
	ctx = await createTestDb();
	actions = await import("@/app/actions/bank/sms-sync");
	senders = await import("@/lib/mail/bank-sender-config");
	accountMutations = await import("@/lib/account-mutations");
	bankImport = await import("@/lib/bank-import");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.gmail_messages).run();
	await ctx.db.delete(ctx.schema.rejected_bank_imports).run();
	await ctx.db.delete(ctx.schema.bank_sender_configs).run();
	await ctx.db.delete(ctx.schema.accounts).run();
});

async function openAccount(startingBalance: number) {
	const id = await accountMutations.createAccountRecord({
		name: "Cash",
		startingBalance,
		offBudget: false,
	});
	await ctx.db
		.update(ctx.schema.transactions)
		.set({ date: "2026-12-20" })
		.where(eq(ctx.schema.transactions.account_id, id))
		.run();
	return id;
}

const importedDates = async () =>
	(await ctx.db.select().from(ctx.schema.transactions).all())
		.filter((row) => row.source === "email")
		.map((row) => row.date);

describe("bank imports before the account started", () => {
	it("skips SMS dated before the starting balance and counts them", async () => {
		const accountId = await openAccount(500000);
		await senders.addBankSenderConfig(SENDER, { accountId });

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", OLD), sms("2", NEW)],
		});

		expect(result).toEqual({
			success: true,
			payload: expect.objectContaining({ inserted: 1, beforeStart: 1 }),
		});
		expect(await importedDates()).toEqual(["2026-12-21"]);
	});

	it("uses the account's creation date when it has no starting balance", async () => {
		const accountId = ctx.makeAccount({
			name: "Wallet",
			created_at: "2026-12-20 09:00:00",
		});
		await senders.addBankSenderConfig(SENDER, { accountId });

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", OLD), sms("2", NEW)],
		});

		expect(result).toEqual({
			success: true,
			payload: expect.objectContaining({ inserted: 1, beforeStart: 1 }),
		});
		expect(await importedDates()).toEqual(["2026-12-21"]);
	});

	it("imports everything when the account predates the messages", async () => {
		const accountId = ctx.makeAccount({
			name: "Wallet",
			created_at: "2000-01-01 00:00:00",
		});
		await senders.addBankSenderConfig(SENDER, { accountId });

		const result = await actions.syncSmsTransactions({
			messages: [sms("1", OLD), sms("2", NEW)],
		});

		expect(result).toEqual({
			success: true,
			payload: expect.objectContaining({ inserted: 2, beforeStart: 0 }),
		});
	});

	it("applies the same rule to stored Gmail messages", async () => {
		const accountId = ctx.makeAccount({
			name: "Bank",
			created_at: "2026-12-20 09:00:00",
		});
		await senders.addBankSenderConfig(GMAIL_SENDER, { accountId });
		await ctx.db
			.insert(ctx.schema.gmail_messages)
			.values([
				{
					id: "gmail-old",
					from: `Bank Alerts <${GMAIL_SENDER}>`,
					body_text: OLD,
					date: "2026-12-10T09:00:00.000Z",
					internal_date: "0",
				},
				{
					id: "gmail-new",
					from: `Bank Alerts <${GMAIL_SENDER}>`,
					body_text: NEW,
					date: "2026-12-21T09:00:00.000Z",
					internal_date: "0",
				},
			])
			.run();

		const result = await bankImport.importEmailTransactions(
			await ctx.db.select().from(ctx.schema.gmail_messages).all(),
			await senders.getEnabledBankSenderConfigs(),
		);

		expect(result).toMatchObject({ inserted: 1, beforeStart: 1 });
		expect(await importedDates()).toEqual(["2026-12-21"]);
	});
});
