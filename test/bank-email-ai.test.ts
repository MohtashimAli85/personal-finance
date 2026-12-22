import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { extractWithAi } from "@/lib/bank-parsers/ai";
import type { BankEmail } from "@/lib/bank-parsers/types";

const usage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const modelReplying = (value: object) =>
	new MockLanguageModelV4({
		doGenerate: async () => ({
			content: [{ type: "text", text: JSON.stringify(value) }],
			finishReason: { unified: "stop", raw: undefined },
			usage,
			warnings: [],
		}),
	});

const countingModel = (value: object) => {
	const doGenerate = vi.fn(async () => ({
		content: [{ type: "text" as const, text: JSON.stringify(value) }],
		finishReason: { unified: "stop" as const, raw: undefined },
		usage,
		warnings: [],
	}));
	return { model: new MockLanguageModelV4({ doGenerate }), doGenerate };
};

const email: BankEmail = {
	from: "Bank Alerts <alerts@examplebank.com>",
	subject: "Transaction alert",
	body: "PKR 640.00 sent from your account xxx1234 to K.SPORTS",
	receivedAt: "2026-09-13T12:00:00.000Z",
};

describe("extractWithAi", () => {
	it("maps a completed transaction onto the parsed shape", async () => {
		const model = modelReplying({
			isTransaction: true,
			amount: 640,
			date: "2026-09-12",
			type: "expense",
			counterparty: "  K. Sports  ",
		});

		await expect(extractWithAi(email, model)).resolves.toEqual({
			amount: 640,
			date: "2026-09-12T12:00:00.000Z",
			type: "expense",
			description: "K. Sports",
		});
	});

	it("returns null when the email is not a transaction", async () => {
		const model = modelReplying({
			isTransaction: false,
			amount: null,
			date: null,
			type: null,
			counterparty: null,
		});

		await expect(extractWithAi(email, model)).resolves.toBeNull();
	});

	it("dates the transaction from the email when no date is given", async () => {
		const model = modelReplying({
			isTransaction: true,
			amount: 640,
			date: null,
			type: "income",
			counterparty: "Ali",
		});

		const result = await extractWithAi(email, model);
		expect(result?.date).toBe("2026-09-13T12:00:00.000Z");
		expect(result?.type).toBe("income");
	});

	it("falls back to a generic description when there is no counterparty", async () => {
		const model = modelReplying({
			isTransaction: true,
			amount: 10,
			date: "2026-09-13",
			type: "expense",
			counterparty: "  ",
		});

		const result = await extractWithAi(email, model);
		expect(result?.description).toBe("Bank Transaction");
	});

	it("returns null for a zero or missing amount", async () => {
		const model = modelReplying({
			isTransaction: true,
			amount: null,
			date: "2026-09-13",
			type: "expense",
			counterparty: "Shop",
		});

		await expect(extractWithAi(email, model)).resolves.toBeNull();
	});
});

describe("extractWithAi privacy filter", () => {
	const sms = (body: string): BankEmail => ({
		from: "HBL-ALERT",
		subject: null,
		body,
		receivedAt: "2026-09-13T12:00:00.000Z",
	});

	it.each([
		"Your OTP code is 493021. Do not share it with anyone.",
		"Your OTP is 493021 for a payment of PKR 5,000.00 at Sample Shop. Do not share it.",
		"Dear customer, your one-time password (OTP) is 774410 for a login attempt.",
		"Your e-commerce transaction OTP is 123456 for amount PKR 500.00 at Sample Shop.",
		"Use code 884422 to authorize debit of PKR 10,000 from your account.",
	])("does not send a passcode message to the model: %s", async (body) => {
		const { model, doGenerate } = countingModel({
			isTransaction: false,
			amount: null,
			date: null,
			type: null,
			counterparty: null,
		});

		await expect(extractWithAi(sms(body), model)).resolves.toBeNull();
		expect(doGenerate).not.toHaveBeenCalled();
	});

	it("still sends a bank debit alert to the model", async () => {
		const { model, doGenerate } = countingModel({
			isTransaction: true,
			amount: 1250,
			date: "2026-09-13",
			type: "expense",
			counterparty: "Sample Shop",
		});

		await extractWithAi(
			sms("PKR 1,250.00 debited from your account xx1234 at Sample Shop"),
			model,
		);
		expect(doGenerate).toHaveBeenCalledTimes(1);
	});
});
