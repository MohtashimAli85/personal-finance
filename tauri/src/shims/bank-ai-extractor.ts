import { invoke } from "@tauri-apps/api/core";
import { createFallbackModel } from "@/lib/ai/fallback";
import { availableModels } from "@/lib/ai/models";
import type { BankEmail, ParsedBankTransaction } from "@/lib/bank-email-parse";
import { emailPrompt, extractWithAi } from "@/lib/bank-parsers/ai";
import {
	LOCAL_EXTRACT_INSTRUCTIONS,
	LOCAL_EXTRACT_SCHEMA,
} from "@/lib/local-ai/extract-prompt";
import { type LocalAnswer, mergeLocalResult } from "@/lib/local-ai/merge";
import { readyLocalModelId } from "../lib/local-model";

export interface Extractor {
	extract: (email: BankEmail) => Promise<ParsedBankTransaction | null>;
	concurrency: number;
}

const LOCAL_SCHEMA = {
	...LOCAL_EXTRACT_SCHEMA,
	required: Object.keys(LOCAL_EXTRACT_SCHEMA.properties),
};

export async function chooseExtractor(): Promise<Extractor | null> {
	const models = await availableModels();
	if (models.length > 0) {
		const model = createFallbackModel(models);
		return { extract: (email) => extractWithAi(email, model), concurrency: 4 };
	}
	const modelId = await readyLocalModelId();
	if (!modelId) return null;
	return {
		extract: async (email) => {
			const raw = await invoke<string>("llm_complete_json", {
				modelId,
				system: LOCAL_EXTRACT_INSTRUCTIONS,
				prompt: emailPrompt(email),
				schema: LOCAL_SCHEMA,
				maxTokens: 96,
				timeoutMs: 60_000,
			});
			return mergeLocalResult(email, JSON.parse(raw) as LocalAnswer);
		},
		concurrency: 1,
	};
}

export async function hasBankExtractor(): Promise<boolean> {
	return (await chooseExtractor()) !== null;
}
