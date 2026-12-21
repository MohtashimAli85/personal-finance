import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let models: typeof import("@/lib/ai/models");
let localServer: typeof import("@/lib/ai/local-server");
let labels: typeof import("@/lib/ai/labels");

beforeAll(async () => {
	await createTestDb();
	models = await import("@/lib/ai/models");
	localServer = await import("@/lib/ai/local-server");
	labels = await import("@/lib/ai/labels");
});

describe("availableModels preferred model", () => {
	const saved = {
		groq: process.env.GROQ_API_KEY,
		gemini: process.env.GEMINI_API_KEY,
	};

	beforeEach(() => {
		process.env.GROQ_API_KEY = "test-groq";
		process.env.GEMINI_API_KEY = "test-gemini";
	});

	afterEach(() => {
		process.env.GROQ_API_KEY = saved.groq;
		process.env.GEMINI_API_KEY = saved.gemini;
		if (saved.groq === undefined) delete process.env.GROQ_API_KEY;
		if (saved.gemini === undefined) delete process.env.GEMINI_API_KEY;
	});

	it("keeps the chain order when no model is preferred", async () => {
		const order = (await models.availableModels(models.MODEL_CHAIN)).map(
			(entry) => entry.model,
		);
		expect(order[0]).toBe("openai/gpt-oss-120b");
	});

	it("moves the preferred model to the front and keeps the rest as fallbacks", async () => {
		const order = (
			await models.availableModels(models.MODEL_CHAIN, "gemini-3.5-flash")
		).map((entry) => entry.model);
		expect(order[0]).toBe("gemini-3.5-flash");
		expect(order).toHaveLength(4);
		expect(order).toContain("openai/gpt-oss-120b");
	});

	it("ignores a preferred model that is not in the chain", async () => {
		const order = (
			await models.availableModels(models.MODEL_CHAIN, "unknown-model")
		).map((entry) => entry.model);
		expect(order[0]).toBe("openai/gpt-oss-120b");
	});
});

describe("coach model order", () => {
	const local = { url: "http://localhost:11434", model: "qwen3.5:4b" };
	const saved = {
		groq: process.env.GROQ_API_KEY,
		gemini: process.env.GEMINI_API_KEY,
	};
	const cloudOrder = [
		"groq:openai/gpt-oss-120b",
		"groq:openai/gpt-oss-20b",
		"gemini:gemini-3.5-flash",
		"gemini:gemini-3.5-flash-lite",
	];

	const order = async (preferred?: string) =>
		(await models.coachModels(preferred)).map(
			(entry) => `${entry.provider}:${entry.model}`,
		);

	beforeEach(async () => {
		delete process.env.GROQ_API_KEY;
		delete process.env.GEMINI_API_KEY;
		await localServer.removeLocalServerConfig();
	});

	afterEach(() => {
		process.env.GROQ_API_KEY = saved.groq;
		process.env.GEMINI_API_KEY = saved.gemini;
		if (saved.groq === undefined) delete process.env.GROQ_API_KEY;
		if (saved.gemini === undefined) delete process.env.GEMINI_API_KEY;
	});

	it("is empty with no cloud key and no local server", async () => {
		expect(await order()).toEqual([]);
		expect(await order(labels.LOCAL_SERVER_VALUE)).toEqual([]);
	});

	it("uses only the local server when no cloud key is set", async () => {
		await localServer.storeLocalServerConfig(local);
		expect(await order()).toEqual(["local:qwen3.5:4b"]);
	});

	it("tries cloud models first and the local server last in Auto", async () => {
		process.env.GROQ_API_KEY = "test-groq";
		process.env.GEMINI_API_KEY = "test-gemini";
		await localServer.storeLocalServerConfig(local);
		expect(await order()).toEqual([...cloudOrder, "local:qwen3.5:4b"]);
	});

	it("returns only the local model when it is picked explicitly", async () => {
		process.env.GROQ_API_KEY = "test-groq";
		await localServer.storeLocalServerConfig(local);
		expect(await order(labels.LOCAL_SERVER_VALUE)).toEqual([
			"local:qwen3.5:4b",
		]);
	});

	it("keeps the cloud pick first and the local server last", async () => {
		process.env.GROQ_API_KEY = "test-groq";
		process.env.GEMINI_API_KEY = "test-gemini";
		await localServer.storeLocalServerConfig(local);
		expect(await order("gemini-3.5-flash")).toEqual([
			"gemini:gemini-3.5-flash",
			"groq:openai/gpt-oss-120b",
			"groq:openai/gpt-oss-20b",
			"gemini:gemini-3.5-flash-lite",
			"local:qwen3.5:4b",
		]);
	});

	it("picks the local model even when its name matches a cloud model", async () => {
		process.env.GEMINI_API_KEY = "test-gemini";
		await localServer.storeLocalServerConfig({
			url: "http://127.0.0.1:1234",
			model: "gemini-3.5-flash",
		});
		expect(await order(labels.LOCAL_SERVER_VALUE)).toEqual([
			"local:gemini-3.5-flash",
		]);
		expect(await order()).toEqual([
			"gemini:gemini-3.5-flash",
			"gemini:gemini-3.5-flash-lite",
			"local:gemini-3.5-flash",
		]);
	});

	it("keeps local out of the models used for quick add and bank email", async () => {
		await localServer.storeLocalServerConfig(local);
		expect(await models.availableModels()).toEqual([]);
		process.env.GROQ_API_KEY = "test-groq";
		expect(
			(await models.availableModels()).map((entry) => entry.provider),
		).not.toContain("local");
	});

	it("gives local and cloud options different picker values", () => {
		expect(
			labels.modelOptionValue({ provider: "local", model: "gemini-3.5-flash" }),
		).not.toBe(
			labels.modelOptionValue({
				provider: "gemini",
				model: "gemini-3.5-flash",
			}),
		);
	});
});
