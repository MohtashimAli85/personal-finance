import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CoachUIMessage } from "@/lib/ai/message-types";
import { createTestDb } from "./db-test-utils";
import { type FakeHit, json, startFakeLocalServer } from "./local-server-fake";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));

const CLOUD_KEYS = [
	"GROQ_API_KEY",
	"GEMINI_API_KEY",
	"ANTHROPIC_API_KEY",
	"OPENAI_API_KEY",
] as const;

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let route: typeof import("@/app/api/chat/route");
let chatStore: typeof import("@/lib/chat");
let labels: typeof import("@/lib/ai/labels");
let localServer: typeof import("@/lib/ai/local-server");
let fake: Awaited<ReturnType<typeof startFakeLocalServer>>;
const saved = Object.fromEntries(
	CLOUD_KEYS.map((key) => [key, process.env[key]]),
);

const userMessage = (text: string): CoachUIMessage => ({
	id: randomUUID(),
	role: "user",
	parts: [{ type: "text", text }],
});

async function post(body: {
	id: string;
	messages: CoachUIMessage[];
	model?: string;
}) {
	const response = await route.POST(
		new Request("http://localhost/api/chat", {
			method: "POST",
			body: JSON.stringify(body),
		}),
	);
	const text = await response.text();
	await new Promise((resolve) => setTimeout(resolve, 20));
	return { response, text };
}

const chatCalls = (hits: FakeHit[]) =>
	hits.filter((hit) => hit.path === "/v1/chat/completions");

beforeAll(async () => {
	ctx = await createTestDb();
	for (const key of CLOUD_KEYS) delete process.env[key];
	chatStore = await import("@/lib/chat");
	labels = await import("@/lib/ai/labels");
	localServer = await import("@/lib/ai/local-server");
	route = await import("@/app/api/chat/route");
	fake = await startFakeLocalServer();
	await localServer.storeLocalServerConfig({
		url: fake.url,
		model: "qwen3.5:4b",
	});
});

afterAll(async () => {
	for (const key of CLOUD_KEYS) {
		if (saved[key] === undefined) delete process.env[key];
		else process.env[key] = saved[key];
	}
	await fake.close();
	ctx.cleanup();
});

describe("POST /api/chat with only a local server", () => {
	it("streams a reply from the local model without asking it for a title", async () => {
		const chatId = `local-${randomUUID().slice(0, 8)}`;
		const { response, text } = await post({
			id: chatId,
			messages: [userMessage("How is my budget looking?")],
		});
		expect(response.status).toBe(200);
		expect(text).toContain("Local reply.");

		const calls = chatCalls(fake.hits);
		expect(calls).toHaveLength(1);
		expect(calls[0].body).toMatchObject({
			model: "qwen3.5:4b",
			reasoning_effort: "none",
		});

		const messages = await chatStore.loadChatMessages(chatId);
		expect(messages.map((message) => message.role)).toEqual([
			"user",
			"assistant",
		]);
		expect(messages[1].metadata?.model).toBe("qwen3.5:4b");
	});

	it("reports a local failure and never reaches a cloud model when local is picked", async () => {
		fake.reset();
		process.env.GROQ_API_KEY = "test-groq";
		fake.respond(() => json({ error: "boom" }, 500));
		const { text } = await post({
			id: `local-pick-${randomUUID().slice(0, 8)}`,
			messages: [userMessage("Hello")],
			model: labels.LOCAL_SERVER_VALUE,
		});
		delete process.env.GROQ_API_KEY;
		expect(text).toContain("Your local server couldn't answer (HTTP 500)");
		expect(text).not.toContain("Groq");
		expect(chatCalls(fake.hits)).toHaveLength(1);
		fake.reset();
	});
});
