import http from "node:http";
import type { AddressInfo } from "node:net";

export type FakeHit = { method: string; path: string; body: unknown };
export type FakeReply = { status?: number; body: string; type?: string };

export const json = (value: unknown, status = 200): FakeReply => ({
	status,
	body: JSON.stringify(value),
});

const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };

export const completion = (content: string) =>
	json({
		id: "chatcmpl-1",
		object: "chat.completion",
		created: 1,
		model: "qwen3.5:4b",
		choices: [
			{
				index: 0,
				message: { role: "assistant", content },
				finish_reason: "stop",
			},
		],
		usage,
	});

export const streamedCompletion = (content: string): FakeReply => ({
	type: "text/event-stream",
	body: [
		{
			id: "chatcmpl-1",
			object: "chat.completion.chunk",
			created: 1,
			model: "qwen3.5:4b",
			choices: [
				{
					index: 0,
					delta: { role: "assistant", content },
					finish_reason: null,
				},
			],
		},
		{
			id: "chatcmpl-1",
			object: "chat.completion.chunk",
			created: 1,
			model: "qwen3.5:4b",
			choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
			usage,
		},
	]
		.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
		.join("")
		.concat("data: [DONE]\n\n"),
});

export const defaultReply = (hit: FakeHit): FakeReply => {
	if (hit.path === "/v1/models") {
		return json({
			object: "list",
			data: [{ id: "qwen3.5:4b" }, { id: "qwen2.5:0.5b" }],
		});
	}
	if (hit.path === "/v1/chat/completions") {
		const stream = (hit.body as { stream?: boolean }).stream;
		return stream ? streamedCompletion("Local reply.") : completion("OK");
	}
	if (hit.path === "/api/ps") {
		return json({ models: [{ name: "qwen3.5:4b", context_length: 16384 }] });
	}
	return json({ error: "not found" }, 404);
};

export async function startFakeLocalServer() {
	const hits: FakeHit[] = [];
	let respond: (hit: FakeHit) => FakeReply = defaultReply;
	const server = http.createServer(async (req, res) => {
		let raw = "";
		for await (const chunk of req) raw += chunk;
		const hit: FakeHit = {
			method: req.method ?? "",
			path: req.url ?? "",
			body: raw ? JSON.parse(raw) : undefined,
		};
		hits.push(hit);
		const reply = respond(hit);
		res.writeHead(reply.status ?? 200, {
			"content-type": reply.type ?? "application/json",
		});
		res.end(reply.body);
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as AddressInfo;
	return {
		url: `http://127.0.0.1:${port}`,
		hits,
		respond(next: (hit: FakeHit) => FakeReply) {
			respond = next;
		},
		reset() {
			hits.length = 0;
			respond = defaultReply;
		},
		close() {
			return new Promise<void>((resolve) => {
				server.closeAllConnections();
				server.close(() => resolve());
			});
		},
	};
}

export async function closedLocalUrl() {
	const server = await startFakeLocalServer();
	const url = server.url;
	await server.close();
	return url;
}
