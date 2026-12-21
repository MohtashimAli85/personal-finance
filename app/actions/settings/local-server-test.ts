"use server";

import { generateText, tool } from "ai";
import { z } from "zod";
import { describeAiError, LOCAL_UNREACHABLE } from "@/lib/ai/errors";
import { localServerFetch } from "@/lib/ai/http-fetch";
import {
	type LocalServerConfig,
	localServerConfigSchema,
	localServerLanguageModel,
	localServerUrlSchema,
} from "@/lib/ai/local-server";

export type LocalServerModelsResult =
	| { success: true; models: string[] }
	| { success: false; message: string };

const MIN_CONTEXT_TOKENS = 8192;

const ping = tool({
	description: "Checks that the connection works.",
	inputSchema: z.object({}),
	execute: async () => "pong",
});

export async function listLocalServerModels(
	url: string,
): Promise<LocalServerModelsResult> {
	const parsed = localServerUrlSchema.safeParse(url);
	if (!parsed.success) {
		return { success: false, message: parsed.error.issues[0].message };
	}
	try {
		const response = await localServerFetch(`${parsed.data}/v1/models`, {
			signal: AbortSignal.timeout(5_000),
		});
		if (!response.ok) {
			return {
				success: false,
				message: `Your local server answered with HTTP ${response.status}.`,
			};
		}
		const body = (await response.json()) as { data?: { id: string }[] };
		const models = (body.data ?? []).map((model) => model.id).sort();
		if (models.length === 0) {
			return {
				success: false,
				message:
					"Your local server has no models. Download one in Ollama or LM Studio first.",
			};
		}
		return { success: true, models };
	} catch {
		return { success: false, message: LOCAL_UNREACHABLE };
	}
}

async function smallContextWarning({
	url,
	model,
}: LocalServerConfig): Promise<string | undefined> {
	try {
		const response = await localServerFetch(`${url}/api/ps`, {
			signal: AbortSignal.timeout(5_000),
		});
		const body = (await response.json()) as {
			models?: { name?: string; context_length?: number }[];
		};
		const context = body.models?.find(
			(loaded) => loaded.name === model,
		)?.context_length;
		if (context === undefined || context >= MIN_CONTEXT_TOKENS) return;
		return `${model} is loaded with a context length of ${context} tokens, which is too low for the coach. It needs about 3,500 tokens before any chat, so raise the context length to 16384 in Ollama's settings.`;
	} catch {
		return undefined;
	}
}

export async function testLocalServer(
	input: LocalServerConfig,
): Promise<ActionState> {
	const parsed = localServerConfigSchema.safeParse(input);
	if (!parsed.success) {
		return { success: false, message: parsed.error.issues[0].message };
	}
	const config = parsed.data;
	try {
		await generateText({
			model: localServerLanguageModel(config),
			prompt: "Reply with the single word OK.",
			tools: { ping },
			maxRetries: 0,
			abortSignal: AbortSignal.timeout(120_000),
		});
	} catch (error) {
		return {
			success: false,
			message: describeAiError(error, "local", { model: config.model }),
		};
	}
	return {
		success: true,
		message:
			(await smallContextWarning(config)) ??
			`Connected. ${config.model} replied.`,
	};
}
