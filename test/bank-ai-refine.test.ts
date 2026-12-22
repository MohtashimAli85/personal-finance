import { randomUUID } from "node:crypto";
import { MockLanguageModelV4 } from "ai/test";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import type { ResolvedModel } from "@/lib/ai/models";
import { FIXTURES } from "@/lib/bank-parsers/fixtures";
import { createTestDb } from "./db-test-utils";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));
vi.mock("@/lib/mail/imap", () => ({ fetchNewEmails: async () => [] }));
vi.mock("@/lib/mail/credentials", () => ({
	getMailCredentials: () => ({ email: "me@gmail.com", appPassword: "x" }),
}));

let mockModels: ResolvedModel[] = [];
vi.mock("@/lib/ai/models", async (importOriginal) => {
	const original = await importOriginal<typeof import("@/lib/ai/models")>();
	return { ...original, availableModels: () => mockModels };
});

let localReady = false;
let localAnswer: import("@/lib/local-ai/merge").LocalAnswer;
const localExtract = vi.fn();
vi.mock("@/lib/local-ai/model-file", () => ({
	installedLocalModel: () => (localReady ? { file: "test.gguf" } : null),
	localModelPath: () => "test.gguf",
}));
vi.mock("@/lib/local-ai/extract", async () => {
	const { mergeLocalResult } = await import("@/lib/local-ai/merge");
	return {
		extractWithLocalModel: async (
			email: import("@/lib/bank-parsers/types").BankEmail,
		) => {
			localExtract();
			return mergeLocalResult(email, localAnswer);
		},
	};
});

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let refine: typeof import("@/app/actions/bank/ai-refine");
let sync: typeof import("@/app/actions/bank/sync");
let senders: typeof import("@/lib/mail/bank-sender-config");

const usage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const fixture = FIXTURES.find((f) => f.name === "bank: instant transfer out");
if (!fixture) throw new Error("missing bank transfer fixture");
const SENDER = "alerts@examplebank.com";
const MESSAGE_ID = "msg-1";

const aiReply = (value: object) =>
	new MockLanguageModelV4({
		doGenerate: async () => ({
			content: [{ type: "text", text: JSON.stringify(value) }],
			finishReason: { unified: "stop", raw: undefined },
			usage,
			warnings: [],
		}),
	});

const useModel = (model: MockLanguageModelV4) => {
	mockModels = [
		{ provider: "groq", model: "test-model", languageModel: model },
	];
};

const onlyTransaction = async () => {
	const rows = await ctx.db.select().from(ctx.schema.transactions).all();
	expect(rows).toHaveLength(1);
	return rows[0];
};

beforeAll(async () => {
	ctx = await createTestDb();
	refine = await import("@/app/actions/bank/ai-refine");
	sync = await import("@/app/actions/bank/sync");
	senders = await import("@/lib/mail/bank-sender-config");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	await ctx.db.delete(ctx.schema.transactions).run();
	await ctx.db.delete(ctx.schema.gmail_messages).run();
	await ctx.db.delete(ctx.schema.rejected_bank_imports).run();
	await ctx.db.delete(ctx.schema.bank_sender_configs).run();
	await ctx.db.delete(ctx.schema.accounts).run();

	await senders.addBankSenderConfig(SENDER, {
		accountId: ctx.makeAccount({
			name: "Bank",
			created_at: "2000-01-01 00:00:00",
		}),
	});
	await ctx.db
		.insert(ctx.schema.gmail_messages)
		.values({
			id: MESSAGE_ID,
			from: fixture.email.from,
			body_text: fixture.email.body,
		})
		.run();
	mockModels = [];
	localReady = false;
	localExtract.mockClear();
});

// The regex pass runs as part of a sync, so these tests drive the real sync.
const regexImport = () => sync.syncBankTransactions();

describe("AI refine pass", () => {
	it("overwrites a pending regex row with the AI reading", async () => {
		await regexImport();
		expect((await onlyTransaction()).notes).toBe("K.SPORTS");

		useModel(
			aiReply({
				isTransaction: true,
				amount: 650,
				date: "2026-09-14",
				type: "expense",
				counterparty: "City Sports",
			}),
		);
		await expect(refine.refineBankTransactionsWithAi()).resolves.toEqual({
			refined: 1,
			skipped: false,
		});

		const tx = await onlyTransaction();
		expect(tx.payment).toBe(65000);
		expect(tx.date).toBe("2026-09-14");
		expect(tx.notes).toBe("City Sports");
		expect(tx.status).toBe("pending");
	});

	it("only renames an accepted row", async () => {
		await regexImport();
		await ctx.db
			.update(ctx.schema.transactions)
			.set({ status: "cleared" })
			.run();

		useModel(
			aiReply({
				isTransaction: true,
				amount: 650,
				date: "2026-09-14",
				type: "expense",
				counterparty: "City Sports",
			}),
		);
		await refine.refineBankTransactionsWithAi();

		const tx = await onlyTransaction();
		expect(tx.payment).toBe(64000);
		expect(tx.date).toBe("2026-09-13");
		expect(tx.notes).toBe("City Sports");
	});

	it("caches the answer so a second run makes no model call", async () => {
		await regexImport();
		const model = aiReply({
			isTransaction: true,
			amount: 640,
			date: "2026-09-13",
			type: "expense",
			counterparty: "City Sports",
		});
		const doGenerate = vi.spyOn(model, "doGenerate");
		useModel(model);

		await refine.refineBankTransactionsWithAi();
		expect(doGenerate).toHaveBeenCalledTimes(1);

		await expect(refine.refineBankTransactionsWithAi()).resolves.toEqual({
			refined: 0,
			skipped: false,
		});
		expect(doGenerate).toHaveBeenCalledTimes(1);
	});

	it("keeps the AI name when the regex import runs again", async () => {
		await regexImport();
		useModel(
			aiReply({
				isTransaction: true,
				amount: 650,
				date: "2026-09-14",
				type: "expense",
				counterparty: "City Sports",
			}),
		);
		await refine.refineBankTransactionsWithAi();

		await regexImport();

		const tx = await onlyTransaction();
		expect(tx.notes).toBe("City Sports");
		expect(tx.payment).toBe(65000);
	});

	it("leaves the regex row alone when the AI says it is not a transaction", async () => {
		await regexImport();
		useModel(
			aiReply({
				isTransaction: false,
				amount: null,
				date: null,
				type: null,
				counterparty: null,
			}),
		);
		await refine.refineBankTransactionsWithAi();

		const tx = await onlyTransaction();
		expect(tx.notes).toBe("K.SPORTS");
		expect(tx.payment).toBe(64000);
	});

	it("skips quietly when no AI key is configured", async () => {
		mockModels = [];
		await expect(refine.refineBankTransactionsWithAi()).resolves.toEqual({
			refined: 0,
			skipped: true,
		});
	});
});

describe("rejecting an imported transaction", () => {
	const rejectOnly = async () => {
		await regexImport();
		await sync.rejectBankTransactions([(await onlyTransaction()).id]);
	};
	const transactionCount = async () =>
		(await ctx.db.select().from(ctx.schema.transactions).all()).length;

	it("is not re-imported by the next sync", async () => {
		await rejectOnly();
		await regexImport();
		expect(await transactionCount()).toBe(0);
	});

	it("is not re-added by the AI refine pass", async () => {
		await rejectOnly();
		useModel(
			aiReply({
				isTransaction: true,
				amount: 650,
				date: "2026-09-14",
				type: "expense",
				counterparty: "City Sports",
			}),
		);
		await refine.refineBankTransactionsWithAi();
		expect(await transactionCount()).toBe(0);
	});
});

describe("messages absorbed into an existing transaction", () => {
	let hashEmailId: typeof import("@/lib/email-hash").hashEmailId;
	beforeAll(async () => {
		({ hashEmailId } = await import("@/lib/email-hash"));
	});

	const storeSms = async () => {
		await ctx.db.delete(ctx.schema.gmail_messages).run();
		await ctx.db
			.insert(ctx.schema.gmail_messages)
			.values({
				id: "sms:1",
				from: SENDER,
				body_text: fixture.email.body,
			})
			.run();
	};

	const reading = aiReply({
		isTransaction: true,
		amount: 640,
		date: "2026-09-13",
		type: "expense",
		counterparty: "City Sports",
	});

	it("never rewrites a manual row an SMS absorbed, and makes no AI call for it", async () => {
		await storeSms();
		await ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: randomUUID(),
				account_id: ctx.makeAccount({ name: "Cash" }),
				payment: 64000,
				date: "2026-09-13",
				notes: "Groceries",
				external_hash: await hashEmailId("sms:1"),
			})
			.run();
		const doGenerate = vi.spyOn(reading, "doGenerate");
		useModel(reading);

		await refine.refineBankTransactionsWithAi();

		expect(doGenerate).not.toHaveBeenCalled();
		const tx = await onlyTransaction();
		expect(tx.notes).toBe("Groceries");
		expect(tx.payment).toBe(64000);
		expect(tx.source).toBe("manual");
	});

	it("does not add a second row for an SMS absorbed by an email row", async () => {
		await storeSms();
		await ctx.db
			.insert(ctx.schema.transactions)
			.values({
				id: randomUUID(),
				account_id: ctx.makeAccount({ name: "Cash" }),
				payment: 64000,
				date: "2026-09-13",
				notes: "K.SPORTS",
				source: "email",
				status: "pending",
				external_hash: await hashEmailId("email-msg-1"),
			})
			.run();
		useModel(reading);

		await refine.refineBankTransactionsWithAi();

		const tx = await onlyTransaction();
		expect(tx.notes).toBe("K.SPORTS");
	});
});

describe("on-device model", () => {
	const answer = {
		amount: 640,
		type: "expense" as const,
		counterparty: "K.SPORTS",
		isTransaction: true,
	};

	it("is skipped when there is no key and no model", async () => {
		await regexImport();
		await expect(refine.refineBankTransactionsWithAi()).resolves.toEqual({
			refined: 0,
			skipped: true,
		});
	});

	it("reads the mail when there is no key", async () => {
		await regexImport();
		localReady = true;
		localAnswer = answer;

		await expect(refine.refineBankTransactionsWithAi()).resolves.toEqual({
			refined: 1,
			skipped: false,
		});
		expect(localExtract).toHaveBeenCalledTimes(1);
		expect((await onlyTransaction()).notes).toBe("K.SPORTS");
	});

	it("is not used when a key is added", async () => {
		await regexImport();
		localReady = true;
		localAnswer = answer;
		useModel(
			aiReply({
				isTransaction: true,
				amount: 640,
				date: "2026-09-13",
				type: "expense",
				counterparty: "City Sports",
			}),
		);

		await refine.refineBankTransactionsWithAi();
		expect(localExtract).not.toHaveBeenCalled();
		expect((await onlyTransaction()).notes).toBe("City Sports");
	});
});
