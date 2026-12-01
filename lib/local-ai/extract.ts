import { emailPrompt } from "@/lib/bank-parsers/ai";
import type {
	BankEmail,
	ParsedBankTransaction,
} from "@/lib/bank-parsers/types";
import {
	LOCAL_EXTRACT_INSTRUCTIONS,
	LOCAL_EXTRACT_SCHEMA,
} from "./extract-prompt";
import { type LocalAnswer, mergeLocalResult } from "./merge";
import { promptLocalModel } from "./session";

export function readWithLocalModel(
	email: BankEmail,
	modelPath: string,
): Promise<LocalAnswer> {
	return promptLocalModel(modelPath, {
		system: LOCAL_EXTRACT_INSTRUCTIONS,
		prompt: emailPrompt(email),
		schema: LOCAL_EXTRACT_SCHEMA,
	});
}

export async function extractWithLocalModel(
	email: BankEmail,
	modelPath: string,
): Promise<ParsedBankTransaction | null> {
	return mergeLocalResult(email, await readWithLocalModel(email, modelPath));
}
