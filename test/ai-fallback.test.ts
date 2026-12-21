import { APICallError, InvalidToolApprovalSignatureError } from "ai";
import { describe, expect, it } from "vitest";
import { AllModelsFailedError, describeChatError } from "@/lib/ai/fallback";

const rateLimited = () =>
	new APICallError({
		message: "rate limited",
		url: "https://api.groq.com",
		requestBodyValues: {},
		statusCode: 429,
	});
const serverClosed = () => new TypeError("fetch failed");

describe("describeChatError", () => {
	it("tells the user an approval expired when its signature no longer verifies", () => {
		const error = new InvalidToolApprovalSignatureError({
			approvalId: "approval-1",
			toolCallId: "call-1",
			reason: "invalid signature",
		});

		expect(describeChatError(error)).toBe(
			"This approval has expired. Ask again.",
		);
	});
});

describe("describeChatError when every model failed", () => {
	it("describes the last cloud failure when a closed local server came last", () => {
		const error = new AllModelsFailedError([
			{ provider: "groq", model: "openai/gpt-oss-120b", error: rateLimited() },
			{ provider: "local", model: "qwen3.5:4b", error: serverClosed() },
		]);
		expect(describeChatError(error)).toBe(
			"Groq rate limit or quota reached. Wait a minute and try again. (tried 2 models)",
		);
	});

	it("describes the local server when only the local model was tried", () => {
		const error = new AllModelsFailedError([
			{ provider: "local", model: "qwen3.5:4b", error: serverClosed() },
		]);
		expect(describeChatError(error)).toBe(
			"Couldn't reach your local server. Make sure Ollama or LM Studio is running.",
		);
	});

	it("asks for setup when no model was tried", () => {
		expect(describeChatError(new AllModelsFailedError([]))).toBe(
			"Set up AI in Settings to use the AI coach.",
		);
	});
});
