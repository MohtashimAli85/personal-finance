import { describe, expect, it } from "vitest";
import { isSmallModel } from "@/lib/ai/local-defaults";

describe("isSmallModel", () => {
	it.each([
		"qwen2.5:0.5b",
		"qwen3:1.7b",
		"qwen3-0.6B",
		"llama3.2:3b",
		"gemma3:270m",
	])("flags %s as under 4B", (model) => {
		expect(isSmallModel(model)).toBe(true);
	});

	it.each([
		"qwen3.5:4b",
		"gpt-oss:20b",
		"llama3.1:8b-instruct-q4_K_M",
		"mistral",
		"phi3:mini",
	])("does not flag %s", (model) => {
		expect(isSmallModel(model)).toBe(false);
	});
});
