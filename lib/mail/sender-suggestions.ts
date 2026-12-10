import "server-only";
import { db, type Executor, withTransaction } from "@/lib/db";
import { fetchSenderCandidates, type SenderCandidate } from "@/lib/mail/imap";
import { getSetting, setSetting } from "@/lib/settings-store";
import { getBankSenderConfigs } from "./bank-sender-config";
import { getMailCredentials } from "./credentials";

const DISMISSED_KEY = "bank_sender_suggestions_dismissed";
const LIMIT = 5;
const GENERIC_WORDS =
	/\b(alerts?|notifications?|no-?reply|services?|e-?statements?|team)\b/gi;

export interface SenderSuggestion {
	email: string;
	accountName: string;
	count: number;
}

export function guessAccountName(name: string | null, email: string): string {
	const cleaned = (name ?? "").replace(GENERIC_WORDS, "").trim();
	if (cleaned) return cleaned.replace(/\s{2,}/g, " ");
	const domain = email.split("@")[1]?.split(".") ?? [];
	return (domain.at(-2) ?? domain[0] ?? email).toUpperCase();
}

export function rankSenderSuggestions(
	candidates: SenderCandidate[],
	excluded: Set<string>,
): SenderSuggestion[] {
	const bySender = new Map<string, { name: string | null; count: number }>();
	for (const candidate of candidates) {
		const email = candidate.address.trim().toLowerCase();
		if (!email.includes("@") || excluded.has(email)) continue;
		const current = bySender.get(email);
		bySender.set(email, {
			name: current?.name ?? (candidate.name?.trim() || null),
			count: (current?.count ?? 0) + 1,
		});
	}
	return [...bySender]
		.sort(([, a], [, b]) => b.count - a.count)
		.slice(0, LIMIT)
		.map(([email, { name, count }]) => ({
			email,
			accountName: guessAccountName(name, email),
			count,
		}));
}

export async function getDismissedSenders(
	executor: Executor = db,
): Promise<string[]> {
	const raw = await getSetting(DISMISSED_KEY, executor);
	return raw ? (JSON.parse(raw) as string[]) : [];
}

export async function dismissSenderSuggestion(email: string): Promise<void> {
	await withTransaction(async (tx) => {
		const dismissed = new Set(await getDismissedSenders(tx));
		dismissed.add(email.trim().toLowerCase());
		await setSetting(DISMISSED_KEY, JSON.stringify([...dismissed]), tx);
	});
}

export async function getSenderSuggestions(): Promise<SenderSuggestion[]> {
	const credentials = await getMailCredentials();
	if (!credentials) return [];
	const [configs, dismissed, candidates] = await Promise.all([
		getBankSenderConfigs(),
		getDismissedSenders(),
		fetchSenderCandidates(credentials),
	]);
	return rankSenderSuggestions(
		candidates,
		new Set([
			credentials.email.toLowerCase(),
			...dismissed,
			...configs.map((config) => config.senderEmail),
		]),
	);
}
