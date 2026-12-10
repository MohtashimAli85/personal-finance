"use server";

import { z } from "zod";
import { parseBankEmail } from "@/lib/bank-email-parse";
import {
	addBankSenderConfig,
	type BankSenderConfig,
	getBankSenderConfigs,
	matchSenderConfig,
	removeBankSenderConfig,
	setBankSenderConfigEnabled,
} from "@/lib/mail/bank-sender-config";
import { getAllEmails } from "@/lib/mail/gmail-store";
import {
	dismissSenderSuggestion,
	getCachedSenderSuggestions,
	refreshSenderSuggestions,
	type SenderSuggestion,
} from "@/lib/mail/sender-suggestions";
import { serverAction } from "@/lib/server-action";
import { UserError } from "@/lib/user-error";
import { id, requiredText } from "@/lib/validation";

export type { BankSenderConfig, SenderSuggestion };

export interface UnparsedEmail {
	id: string;
	subject: string | null;
	date: string | null;
	from: string | null;
}

/**
 * Bank emails that read like a transaction (they name an amount and a debit or
 * credit) but that neither a template nor the AI pass could parse. These are genuine parser gaps -
 * ordinary alerts such as login notices are excluded, so an empty list means
 * nothing is being silently dropped.
 */
export async function listUnparsedBankEmailsAction(): Promise<UnparsedEmail[]> {
	const configs = (await getBankSenderConfigs()).filter(
		(config) => config.enabled,
	);
	if (configs.length === 0) return [];

	const unparsed: UnparsedEmail[] = [];
	for (const email of await getAllEmails()) {
		if (!matchSenderConfig(email.from, configs)) continue;
		// The AI pass has already read it, so it isn't stuck anymore.
		if (email.ai_parse) continue;

		const outcome = parseBankEmail({
			from: email.from,
			subject: email.subject,
			body: email.body_text ?? "",
			receivedAt: email.date,
		});
		if (outcome.failure !== "unrecognized-format") continue;

		unparsed.push({
			id: email.id,
			subject: email.subject,
			date: email.date,
			from: email.from,
		});
	}

	return unparsed.slice(0, 25);
}

export async function listBankSenderConfigsAction(): Promise<
	BankSenderConfig[]
> {
	return await getBankSenderConfigs();
}

export async function getCachedBankSenderSuggestionsAction() {
	try {
		return await getCachedSenderSuggestions();
	} catch (error) {
		console.error("Sender suggestions cache failed:", error);
		return null;
	}
}

export async function refreshBankSenderSuggestionsAction(): Promise<
	SenderSuggestion[] | null
> {
	try {
		return await refreshSenderSuggestions();
	} catch (error) {
		console.error("Sender suggestions failed:", error);
		return null;
	}
}

export const dismissBankSenderSuggestionAction = serverAction(
	z.email(),
	async (email) => {
		await dismissSenderSuggestion(email);
	},
);

export const addBankSenderConfigAction = serverAction(
	z.object({
		senderEmail: z
			.string()
			.trim()
			.pipe(z.email("Enter a valid email address.")),
		accountName: requiredText("Account name"),
	}),
	async ({ senderEmail, accountName }) => {
		try {
			await addBankSenderConfig(senderEmail, accountName);
		} catch {
			throw new UserError("That sender is already configured.");
		}
	},
);

export const setBankSenderConfigEnabledAction = serverAction(
	z.object({ id, enabled: z.boolean() }),
	async ({ id, enabled }) => {
		await setBankSenderConfigEnabled(id, enabled);
	},
);

export const removeBankSenderConfigAction = serverAction(
	id,
	async (configId) => {
		await removeBankSenderConfig(configId);
	},
);
