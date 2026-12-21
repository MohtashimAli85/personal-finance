import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { providerFetch } from "@/lib/ai/http-fetch";
import { LOCAL_SERVER_VALUE } from "@/lib/ai/labels";
import {
	getLocalServerConfig,
	localServerLanguageModel,
} from "@/lib/ai/local-server";
import { type AiProvider, getApiKey } from "@/lib/settings";

export type ModelProvider = AiProvider | "local";

export interface ModelEntry {
	provider: ModelProvider;
	model: string;
}

type CloudModelEntry = ModelEntry & { provider: AiProvider };

export const MODEL_CHAIN: CloudModelEntry[] = [
	{ provider: "groq", model: "openai/gpt-oss-120b" },
	{ provider: "groq", model: "openai/gpt-oss-20b" },
	{ provider: "gemini", model: "gemini-3.5-flash" },
	{ provider: "gemini", model: "gemini-3.5-flash-lite" },
	{ provider: "anthropic", model: "claude-haiku-5-5" },
	{ provider: "openai", model: "gpt-5.4-nano" },
];

export interface ResolvedModel extends ModelEntry {
	languageModel: LanguageModelV4;
}

function createModel(entry: CloudModelEntry, apiKey: string): LanguageModelV4 {
	switch (entry.provider) {
		case "groq":
			return createGroq({ apiKey, fetch: providerFetch })(entry.model);
		case "gemini":
			return createGoogle({ apiKey, fetch: providerFetch })(entry.model);
		case "anthropic":
			return createAnthropic({ apiKey, fetch: providerFetch })(entry.model);
		case "openai":
			return createOpenAI({ apiKey, fetch: providerFetch })(entry.model);
	}
}

export async function availableModels(
	chain: CloudModelEntry[] = MODEL_CHAIN,
	preferred?: string,
): Promise<ResolvedModel[]> {
	const keys = new Map<AiProvider, string | null>();
	const resolved: ResolvedModel[] = [];
	for (const entry of chain) {
		if (!keys.has(entry.provider)) {
			keys.set(entry.provider, await getApiKey(entry.provider));
		}
		const apiKey = keys.get(entry.provider);
		if (apiKey) {
			resolved.push({ ...entry, languageModel: createModel(entry, apiKey) });
		}
	}
	const index = resolved.findIndex((entry) => entry.model === preferred);
	if (index > 0) resolved.unshift(...resolved.splice(index, 1));
	return resolved;
}

/** The coach's models in the order to try them. Auto: cloud models, then the local server.
 * An explicit local pick returns only the local model, so finances never go to a cloud provider silently. */
export async function coachModels(
	preferred?: string,
): Promise<ResolvedModel[]> {
	const config = await getLocalServerConfig();
	const local: ResolvedModel[] = config
		? [
				{
					provider: "local",
					model: config.model,
					languageModel: localServerLanguageModel(config),
				},
			]
		: [];
	if (preferred === LOCAL_SERVER_VALUE) return local;
	return [...(await availableModels(MODEL_CHAIN, preferred)), ...local];
}

export async function coachModelEntries(): Promise<ModelEntry[]> {
	return (await coachModels()).map(({ provider, model }) => ({
		provider,
		model,
	}));
}
