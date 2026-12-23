import type { BankEmail, ParsedBankTransaction } from "@/lib/bank-email-parse";
import { extractWithLocalModel } from "@/lib/local-ai/extract";
import { installedLocalModel, localModelPath } from "@/lib/local-ai/model-file";

export interface Extractor {
	extract: (email: BankEmail) => Promise<ParsedBankTransaction | null>;
	concurrency: number;
}

// A cloud key gives the best answers; without one, the on-device model reads
// the mail on this computer, one email at a time.
export async function chooseExtractor(): Promise<Extractor | null> {
	const { cloudExtractor } = await import("@/lib/bank-ai-cloud");
	const cloud = await cloudExtractor();
	if (cloud) return cloud;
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
