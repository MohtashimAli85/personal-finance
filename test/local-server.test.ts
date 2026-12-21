import { randomUUID } from "node:crypto";
import { APICallError } from "ai";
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
import type { CoachUIMessage } from "@/lib/ai/message-types";
import type { ResolvedModel } from "@/lib/ai/models";
import { createTestDb } from "./db-test-utils";
import {
	closedLocalUrl,
	completion,
	type FakeHit,
	type FakeReply,
	json,
	startFakeLocalServer,
} from "./local-server-fake";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let localServer: typeof import("@/lib/ai/local-server");
let errors: typeof import("@/lib/ai/errors");
let fallback: typeof import("@/lib/ai/fallback");
let title: typeof import("@/lib/ai/title");
let chatStore: typeof import("@/lib/chat");
let actions: typeof import("@/app/actions/settings/local-server-test");
let mutations: typeof import("@/app/actions/settings/local-server-mutations");
let generateText: typeof import("ai").generateText;
let fake: Awaited<ReturnType<typeof startFakeLocalServer>>;

const usage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const apiError = (statusCode: number, responseBody?: string) =>
	new APICallError({
		message: "failed",
		url: "http://localhost:11434/v1/chat/completions",
		requestBodyValues: {},
		statusCode,
		responseBody,
	});

const localModel = (model: MockLanguageModelV4): ResolvedModel => ({
	provider: "local",
	model: "qwen3.5:4b",
	languageModel: model,
});

const titleReply = (text: string) =>
	new MockLanguageModelV4({
		doGenerate: async () => ({
			content: [{ type: "text", text }],
			finishReason: { unified: "stop", raw: undefined },
			usage,
			warnings: [],
		}),
	});

beforeAll(async () => {
	ctx = await createTestDb();
	localServer = await import("@/lib/ai/local-server");
	errors = await import("@/lib/ai/errors");
	fallback = await import("@/lib/ai/fallback");
	title = await import("@/lib/ai/title");
	chatStore = await import("@/lib/chat");
	actions = await import("@/app/actions/settings/local-server-test");
	mutations = await import("@/app/actions/settings/local-server-mutations");
	({ generateText } = await import("ai"));
	fake = await startFakeLocalServer();
});

afterAll(async () => {
	await fake.close();
	ctx.cleanup();
});

beforeEach(async () => {
	fake.reset();
	await localServer.removeLocalServerConfig();
});

describe("local server URL", () => {
	const parse = (url: string) =>
		localServer.localServerUrlSchema.safeParse(url);

	it("accepts http on localhost or 127.0.0.1 on any port", () => {
		expect(parse("http://localhost:11434").data).toBe("http://localhost:11434");
		expect(parse("http://127.0.0.1:1234").data).toBe("http://127.0.0.1:1234");
		expect(parse("http://localhost").data).toBe("http://localhost");
	});

	it("drops trailing slashes and a trailing /v1", () => {
		expect(parse("  http://localhost:11434/v1/ ").data).toBe(
			"http://localhost:11434",
		);
		expect(parse("http://127.0.0.1:1234//").data).toBe("http://127.0.0.1:1234");
	});

	it("rejects anything that is not an address on this computer", () => {
		for (const url of [
			"",
			"localhost:11434",
			"https://localhost:11434",
			"http://192.168.1.20:11434",
			"http://example.com",
			"http://localhost:11434/api",
			"http://localhost:11434?x=1",
		]) {
			const result = parse(url);
			expect(result.success, url).toBe(false);
			expect(result.error?.issues[0].message).toBe(
				"Use an address on this computer, such as http://localhost:11434.",
			);
		}
	});
});

describe("local server settings", () => {
	it("stores, reads back, replaces and removes the config", async () => {
		expect(await localServer.getLocalServerConfig()).toBeNull();

		await localServer.storeLocalServerConfig({
			url: "http://localhost:11434",
			model: "qwen3.5:4b",
		});
		expect(await localServer.getLocalServerConfig()).toEqual({
			url: "http://localhost:11434",
			model: "qwen3.5:4b",
		});

		await localServer.storeLocalServerConfig({
			url: "http://127.0.0.1:1234",
			model: "qwen2.5:0.5b",
		});
		expect(await localServer.getLocalServerConfig()).toEqual({
			url: "http://127.0.0.1:1234",
			model: "qwen2.5:0.5b",
		});

		await localServer.removeLocalServerConfig();
		expect(await localServer.getLocalServerConfig()).toBeNull();
		const keys = (
			await ctx.db.select().from(ctx.schema.app_settings).all()
		).map((row) => row.key);
		expect(keys.filter((key) => key.startsWith("local_server"))).toEqual([]);
	});

	it("saves a normalised address through the save action", async () => {
		const saved = await mutations.saveLocalServer({
			url: "http://localhost:11434/v1/",
			model: " qwen3.5:4b ",
		});
		expect(saved.success).toBe(true);
		expect(await localServer.getLocalServerConfig()).toEqual({
			url: "http://localhost:11434",
			model: "qwen3.5:4b",
		});

		const rejected = await mutations.saveLocalServer({
			url: "https://api.example.com",
			model: "qwen3.5:4b",
		});
		expect(rejected.success).toBe(false);
		expect(rejected.errors?.url?.message).toMatch(/^Use an address/);

		await mutations.clearLocalServer(undefined);
		expect(await localServer.getLocalServerConfig()).toBeNull();
	});
});

describe("local server errors", () => {
	const describeLocal = (error: unknown, model = "qwen3.5:4b") =>
		errors.describeAiError(error, "local", { model });

	it("says the server is unreachable when there is no HTTP status", () => {
		const unreachable =
			"Couldn't reach your local server. Make sure Ollama or LM Studio is running.";
		expect(describeLocal(new TypeError("fetch failed"))).toBe(unreachable);
		expect(describeLocal("Failed to fetch")).toBe(unreachable);
		expect(describeLocal(apiError(undefined as unknown as number))).toBe(
			unreachable,
		);
	});

	it("explains a model without tool support", () => {
		expect(
			describeLocal(
				apiError(
					400,
					'{"error":"registry.ollama.ai/library/qwen2.5:0.5b does not support tools"}',
				),
				"qwen2.5:0.5b",
			),
		).toBe(
			"qwen2.5:0.5b can't look up your budget because it doesn't support tools. Pick another model in Settings.",
		);
	});

	it("asks for the model to be downloaded or picked again on 404", () => {
		expect(describeLocal(apiError(404, '{"error":"model not found"}'))).toBe(
			"qwen3.5:4b isn't on your local server. Download it again in Ollama or LM Studio, or pick another model in Settings.",
		);
	});

	it("says the server refused the app on 401 and 403, not that a key was rejected", () => {
		for (const status of [401, 403]) {
			const message = describeLocal(apiError(status));
			expect(message).toBe(
				"Your local server refused the request from this app. Check its settings and try again.",
			);
		}
	});

	it("never mentions the internet, API keys or .env", () => {
		const messages = [
			describeLocal(new TypeError("fetch failed")),
			describeLocal(apiError(400)),
			describeLocal(apiError(401)),
			describeLocal(apiError(403)),
			describeLocal(apiError(404)),
			describeLocal(apiError(500)),
		];
		for (const message of messages) {
			expect(message).not.toMatch(/internet|API key|\.env|key/i);
		}
	});

	it("reports the local model when every model fails", () => {
		const message = fallback.describeChatError(
			new fallback.AllModelsFailedError([
				{ provider: "local", model: "qwen3.5:4b", error: apiError(404) },
			]),
		);
		expect(message).toMatch(/^qwen3\.5:4b isn't on your local server/);
	});
});

describe("local server thinking", () => {
	it("sends reasoning_effort none even when medium is asked for", async () => {
		const result = await generateText({
			model: localServer.localServerLanguageModel({
				url: fake.url,
				model: "qwen3.5:4b",
			}),
			prompt: "Say OK.",
			reasoning: "medium",
		});
		expect(result.text).toBe("OK");
		const hit = fake.hits.find((h) => h.path === "/v1/chat/completions");
		expect(hit?.body).toMatchObject({
			model: "qwen3.5:4b",
			reasoning_effort: "none",
		});
	});
});

describe("local server titles", () => {
	const messages: CoachUIMessage[] = [
		{
			id: randomUUID(),
			role: "user",
			parts: [{ type: "text", text: "How much did I save last month?" }],
		},
	];

	it("never asks a local model for a title", async () => {
		const chatId = `title-local-${randomUUID().slice(0, 8)}`;
		await chatStore.ensureChat(chatId);
		const local = titleReply("Should not be used");
		await title.generateChatTitle(chatId, messages, [localModel(local)]);
		expect(local.doGenerateCalls).toHaveLength(0);
		expect((await chatStore.getChat(chatId))?.title).toBe(
			"How much did I save last month?",
		);
	});

	it("uses a cloud model for the title and still skips the local one", async () => {
		const chatId = `title-mixed-${randomUUID().slice(0, 8)}`;
		await chatStore.ensureChat(chatId);
		const local = titleReply("Local title");
		const cloud = titleReply("Savings check");
		await title.generateChatTitle(chatId, messages, [
			localModel(local),
			{ provider: "groq", model: "openai/gpt-oss-120b", languageModel: cloud },
		]);
		expect(local.doGenerateCalls).toHaveLength(0);
		expect(cloud.doGenerateCalls).toHaveLength(1);
		expect((await chatStore.getChat(chatId))?.title).toBe("Savings check");
	});
});

describe("local server actions", () => {
	it("lists the models on the server, sorted, from any address form", async () => {
		const result = await actions.listLocalServerModels(`${fake.url}/v1/`);
		expect(result).toEqual({
			success: true,
			models: ["qwen2.5:0.5b", "qwen3.5:4b"],
		});
	});

	it("explains an address that is not on this computer", async () => {
		expect(
			await actions.listLocalServerModels("https://api.example.com"),
		).toEqual({
			success: false,
			message:
				"Use an address on this computer, such as http://localhost:11434.",
		});
	});

	it("explains when the server has no models", async () => {
		fake.respond(() => json({ object: "list", data: [] }));
		const result = await actions.listLocalServerModels(fake.url);
		expect(result).toEqual({
			success: false,
			message:
				"Your local server has no models. Download one in Ollama or LM Studio first.",
		});
	});

	it("explains when nothing is listening on the port", async () => {
		const result = await actions.listLocalServerModels(await closedLocalUrl());
		expect(result).toEqual({
			success: false,
			message:
				"Couldn't reach your local server. Make sure Ollama or LM Studio is running.",
		});
	});

	it("tests the model with a tool attached and reports success", async () => {
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "qwen3.5:4b",
		});
		expect(result).toEqual({
			success: true,
			message: "Connected. qwen3.5:4b replied.",
		});
		const hit = fake.hits.find((h) => h.path === "/v1/chat/completions");
		const body = hit?.body as { tools?: unknown[] } | undefined;
		expect(body?.tools).toHaveLength(1);
	});

	it("warns when the loaded context is too small for the coach", async () => {
		fake.respond((hit: FakeHit): FakeReply => {
			if (hit.path === "/api/ps") {
				return json({ models: [{ name: "qwen3.5:4b", context_length: 4096 }] });
			}
			return completion("OK");
		});
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "qwen3.5:4b",
		});
		expect(result.success).toBe(true);
		expect(result.message).toMatch(/context length of 4096 tokens/);
		expect(result.message).toMatch(/16384 in Ollama's settings/);
	});

	it("still succeeds when the server has no /api/ps (LM Studio)", async () => {
		fake.respond(
			(hit: FakeHit): FakeReply =>
				hit.path === "/v1/chat/completions" ? completion("OK") : json({}, 404),
		);
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "qwen3.5:4b",
		});
		expect(result).toEqual({
			success: true,
			message: "Connected. qwen3.5:4b replied.",
		});
	});

	it("reports a model without tool support", async () => {
		fake.respond(() =>
			json(
				{
					error:
						"registry.ollama.ai/library/qwen2.5:0.5b does not support tools",
				},
				400,
			),
		);
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "qwen2.5:0.5b",
		});
		expect(result).toEqual({
			success: false,
			message:
				"qwen2.5:0.5b can't look up your budget because it doesn't support tools. Pick another model in Settings.",
		});
	});

	it("reports a missing model", async () => {
		fake.respond(() => json({ error: "model 'nope:1b' not found" }, 404));
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "nope:1b",
		});
		expect(result.success).toBe(false);
		expect(result.message).toMatch(/^nope:1b isn't on your local server/);
	});

	it("reports a refused request on 403", async () => {
		fake.respond(() => json({ error: "forbidden" }, 403));
		const result = await actions.testLocalServer({
			url: fake.url,
			model: "qwen3.5:4b",
		});
		expect(result.message).toBe(
			"Your local server refused the request from this app. Check its settings and try again.",
		);
	});

	it("reports an unreachable server for a wrong port", async () => {
		const result = await actions.testLocalServer({
			url: await closedLocalUrl(),
			model: "qwen3.5:4b",
		});
		expect(result).toEqual({
			success: false,
			message:
				"Couldn't reach your local server. Make sure Ollama or LM Studio is running.",
		});
	});
});
