import type { LanguageModelV4 } from "@ai-sdk/provider";
import { generateText, Output } from "ai";
import { createFallbackModel } from "@/lib/ai/fallback";
import { availableModels } from "@/lib/ai/models";
import type { Extractor } from "@/lib/bank-ai-extractor";
import type { BankEmail, ParsedBankTransaction } from "@/lib/bank-email-parse";
import { parseBankEmail } from "@/lib/bank-parsers";
import {
	emailPrompt,
	extractionSchema,
	INSTRUCTIONS,
	toTransaction,
} from "@/lib/bank-parsers/ai";

export async function cloudExtractor(): Promise<Extractor | null> {
	const models = await availableModels();
	if (models.length === 0) return null;
	const model = createFallbackModel(models);
	return { extract: (email) => extractWithAi(email, model), concurrency: 4 };
}

// Messages the on-device parser already rules out (OTPs, login alerts, promos)
// never leave the phone; the model is only asked about bank messages.
export async function extractWithAi(
	email: BankEmail,
	model: LanguageModelV4,
): Promise<ParsedBankTransaction | null> {
	if (parseBankEmail(email).failure === "not-a-transaction") return null;
	const { output } = await generateText({
		model,
		instructions: INSTRUCTIONS,
		prompt: emailPrompt(email),
		output: Output.object({ schema: extractionSchema }),
		reasoning: "low",
		maxRetries: 0,
		abortSignal: AbortSignal.timeout(20_000),
	});
	return toTransaction(output, email);
}
