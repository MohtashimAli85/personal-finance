import { invoke } from "@tauri-apps/api/core";
import PostalMime, { type Address } from "postal-mime";
import type { MailCredentials } from "@/lib/mail/credentials";
import {
	MailAuthError,
	type ProcessedEmail,
	SENDER_CANDIDATE_LIMIT,
	SENDER_CANDIDATE_QUERY,
	type SenderCandidate,
	stripHtml,
	toGmailId,
} from "@/lib/mail/processed-email";
import { getBankSyncAt } from "@/lib/mail/sync-state";

export { MailAuthError };
export type { ProcessedEmail, SenderCandidate };

interface FetchedMessage {
	uid: number;
	internalDate: number | null;
	messageId: string | null;
	gmailMessageId: string | null;
	rawBase64: string;
}

const MAX_MESSAGES = 250;
const SINCE_MARGIN_MS = 3 * 24 * 60 * 60 * 1000;

function mailError(error: unknown): Error {
	const raw = error instanceof Error ? error.message : String(error);
	const match =
		/^(auth|network|tls|timeout|folder_missing|protocol):\s*(.*)$/.exec(raw);
	const kind = match?.[1] ?? "";
	const message = match?.[2] ?? raw;
	if (kind === "auth") return new MailAuthError();
	switch (kind) {
		case "timeout":
			return new Error("Gmail took too long to respond. Try again.");
		case "tls":
			return new Error("Couldn't establish a secure connection to Gmail.");
		case "folder_missing":
			return new Error("That Gmail folder couldn't be opened.");
		case "protocol":
			return new Error("Gmail sent a response this app couldn't read.");
		case "network":
			return new Error(
				"Couldn't reach Gmail. Check your connection and that IMAP is enabled.",
			);
		default:
			return new Error(message || "Gmail sync failed.");
	}
}

export async function verifyCredentials(
	credentials: MailCredentials,
): Promise<void> {
	try {
		await invoke("mail_test_connection", {
			email: credentials.email,
			appPassword: credentials.appPassword,
		});
	} catch (error) {
		throw mailError(error);
	}
}

function decodeBase64(base64: string): Uint8Array {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
}

function formatFrom(from: Address | undefined): string | null {
	if (!from) return null;
	if (from.address) {
		return from.name ? `${from.name} <${from.address}>` : from.address;
	}
	return from.name || null;
}

async function toProcessedEmail(
	message: FetchedMessage,
): Promise<ProcessedEmail> {
	const parsed = await PostalMime.parse(decodeBase64(message.rawBase64));
	const bodyText =
		parsed.text?.trim() || (parsed.html ? stripHtml(parsed.html) : "");
	const id = message.gmailMessageId
		? toGmailId(message.gmailMessageId)
		: (parsed.messageId ?? String(message.uid));
	return {
		id,
		threadId: id,
		from: formatFrom(parsed.from),
		subject: parsed.subject ?? null,
		date: parsed.date ?? null,
		internalDate: message.internalDate ? String(message.internalDate) : null,
		snippet: bodyText.slice(0, 200),
		bodyText,
	};
}

// Reads the newest alerts from each sender. The Rust side searches the
// mailbox and returns raw messages; this side parses them the same way the
// desktop app does, then drops ids that are already stored.
export async function fetchNewEmails(
	credentials: MailCredentials,
	senders: string[],
	knownIds: Set<string>,
): Promise<ProcessedEmail[]> {
	if (senders.length === 0) return [];
	const lastSyncAt = await getBankSyncAt().catch(() => null);
	const sinceDate = lastSyncAt
		? new Date(lastSyncAt - SINCE_MARGIN_MS).toISOString().slice(0, 10)
		: undefined;

	let messages: FetchedMessage[];
	try {
		messages = await invoke<FetchedMessage[]>("mail_fetch", {
			email: credentials.email,
			appPassword: credentials.appPassword,
			senders,
			maxMessages: MAX_MESSAGES,
			sinceDate,
		});
	} catch (error) {
		throw mailError(error);
	}

	const fresh = messages.filter((message) => {
		const id = message.gmailMessageId
			? toGmailId(message.gmailMessageId)
			: message.messageId;
		return !id || !knownIds.has(id);
	});
	return Promise.all(fresh.map(toProcessedEmail));
}

export async function fetchSenderCandidates(
	credentials: MailCredentials,
): Promise<SenderCandidate[]> {
	try {
		return await invoke<SenderCandidate[]>("mail_sender_candidates", {
			email: credentials.email,
			appPassword: credentials.appPassword,
			query: SENDER_CANDIDATE_QUERY,
			maxMessages: SENDER_CANDIDATE_LIMIT,
		});
	} catch (error) {
		throw mailError(error);
	}
}
