import { describe, expect, it } from "vitest";
import { modelPickerLabel, PROVIDER_LABELS } from "@/lib/ai/labels";

describe("provider labels", () => {
	it("names every provider", () => {
		expect(PROVIDER_LABELS).toEqual({
			groq: "Groq",
			gemini: "Gemini",
			anthropic: "Claude",
			openai: "OpenAI",
			local: "Local server",
		});
	});

	it("marks a local model as on this computer in the picker", () => {
		expect(modelPickerLabel({ provider: "local", model: "qwen3.5:4b" })).toBe(
			"qwen3.5:4b (this computer)",
		);
		expect(
			modelPickerLabel({ provider: "groq", model: "openai/gpt-oss-120b" }),
		).toBe("GPT-OSS 120B (Groq)");
	});
});
