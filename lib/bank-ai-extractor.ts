import { createFallbackModel } from "@/lib/ai/fallback";
import { availableModels } from "@/lib/ai/models";
import type { BankEmail, ParsedBankTransaction } from "@/lib/bank-email-parse";
import { extractWithAi } from "@/lib/bank-parsers/ai";
import { extractWithLocalModel } from "@/lib/local-ai/extract";
import { installedLocalModel, localModelPath } from "@/lib/local-ai/model-file";

export interface Extractor {
	extract: (email: BankEmail) => Promise<ParsedBankTransaction | null>;
	concurrency: number;
}

// A cloud key gives the best answers; without one, the on-device model reads
// the mail on this computer, one email at a time.
export async function chooseExtractor(): Promise<Extractor | null> {
	const models = await availableModels();
	if (models.length > 0) {
		const model = createFallbackModel(models);
		return { extract: (email) => extractWithAi(email, model), concurrency: 4 };
	}
	const local = installedLocalModel();
	if (local) {
		return {
			extract: (email) => extractWithLocalModel(email, localModelPath(local)),
			concurrency: 1,
		};
	}
	return null;
}

export async function hasBankExtractor(): Promise<boolean> {
	return (await chooseExtractor()) !== null;
}
