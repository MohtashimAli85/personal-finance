"use server";

import { generateText } from "ai";
import { z } from "zod";
import { describeAiError } from "@/lib/ai/errors";
import { modelLabel } from "@/lib/ai/labels";
import { availableModels, MODEL_CHAIN } from "@/lib/ai/models";
import { AI_PROVIDERS, getApiKeySource } from "@/lib/settings";

const provider = z.enum(AI_PROVIDERS, { error: "Unknown provider." });

export async function testAiConnection(name: string): Promise<ActionState> {
	const parsed = provider.safeParse(name);
	if (!parsed.success) return { success: false, message: "Unknown provider." };
	const [model] = await availableModels(
		MODEL_CHAIN.filter((entry) => entry.provider === parsed.data),
	);
	if (!model) {
		return { success: false, message: "No usable API key for this provider." };
	}

	try {
		await generateText({
			model: model.languageModel,
			prompt: "Reply with the single word OK.",
			reasoning: "low",
			maxRetries: 0,
			abortSignal: AbortSignal.timeout(20_000),
		});
		return {
			success: true,
			message: `Connected. ${modelLabel(model.model)} replied.`,
		};
	} catch (error) {
		return {
			success: false,
			message: describeAiError(error, parsed.data, {
				source: await getApiKeySource(parsed.data),
				inSettings: true,
			}),
		};
	}
}
