import type { GbnfJsonSchema, GbnfJsonSchemaToType } from "node-llama-cpp";

const TIMEOUT_MS = 60_000;

async function loadSession(modelPath: string) {
	const { getLlama, LlamaChatSession, QwenChatWrapper } = await import(
		"node-llama-cpp"
	);
	const llama = await getLlama({ build: "never" });
	const model = await llama.loadModel({ modelPath });
	const context = await model.createContext({ contextSize: 4096 });
	const session = new LlamaChatSession({
		contextSequence: context.getSequence(),
		chatWrapper: new QwenChatWrapper({ thoughts: "discourage" }),
	});
	return { llama, model, session };
}

let loaded: { path: string; ready: ReturnType<typeof loadSession> } | null =
	null;

// Switching models frees the old one instead of keeping both in memory.
function sessionFor(modelPath: string) {
	if (loaded?.path !== modelPath) {
		void loaded?.ready.then(({ model }) => model.dispose()).catch(() => {});
		loaded = { path: modelPath, ready: loadSession(modelPath) };
	}
	return loaded.ready;
}

let queue: Promise<unknown> = Promise.resolve();

/** Asks the on-device model one question whose answer must match `schema`.
 * There is one context sequence, so questions are answered one at a time. */
export function promptLocalModel<const T extends GbnfJsonSchema>(
	modelPath: string,
	{
		system,
		prompt,
		schema,
	}: { system: string; prompt: string; schema: Readonly<T> & GbnfJsonSchema },
): Promise<GbnfJsonSchemaToType<T>> {
	const ready = sessionFor(modelPath);
	const run = queue.then(async () => {
		const { llama, session } = await ready;
		const grammar = await llama.createGrammarForJsonSchema(schema);
		session.setChatHistory([{ type: "system", text: system }]);
		const answer = await session.prompt(prompt, {
			grammar,
			temperature: 0,
			maxTokens: 200,
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		return grammar.parse(answer);
	});
	queue = run.catch(() => {});
	return run;
}
