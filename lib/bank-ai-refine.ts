import { eq } from "drizzle-orm";
import { chooseExtractor, type Extractor } from "@/lib/bank-ai-extractor";
import {
	type ParsedBankTransaction,
	parseBankEmail,
} from "@/lib/bank-email-parse";
import {
	hashEmailId,
	resolveAccountId,
	toBankEmail,
	transactionFields,
} from "@/lib/bank-import";
import { isRejectedImport } from "@/lib/bank-review";
import { manualClaimHashes } from "@/lib/bank-sms-match";
import { type Executor, withTransaction } from "@/lib/db";
import { type gmail_messages, transactions } from "@/lib/db/schema";
import {
	type BankSenderConfig,
	getEnabledBankSenderConfigs,
	matchSenderConfig,
} from "@/lib/mail/bank-sender-config";
import { getEmailsMissingAiParse, saveAiParse } from "@/lib/mail/gmail-store";

const BATCH_SIZE = 50;

type StoredEmail = typeof gmail_messages.$inferSelect;

/**
 * Asks an AI model to read bank emails the regex pass has not refined yet.
 * Each successful answer is cached on the email, so it is never asked twice.
 */
export async function refineBankTransactions(): Promise<{
	refined: number;
	skipped: boolean;
}> {
	const extractor = await chooseExtractor();
	if (!extractor) return { refined: 0, skipped: true };

	const configs = await getEnabledBankSenderConfigs();
	const claimed = await manualClaimHashes();
	const queue: { email: StoredEmail; config: BankSenderConfig }[] = [];
	for (const email of await getEmailsMissingAiParse()) {
		if (queue.length === BATCH_SIZE) break;
		const config = matchSenderConfig(email.from, configs);
		if (!config || claimed.has(await hashEmailId(email.id))) continue;
		queue.push({ email, config });
	}

	let refined = 0;
	for (let i = 0; i < queue.length; i += extractor.concurrency) {
		const results = await Promise.all(
			queue
				.slice(i, i + extractor.concurrency)
				.map(({ email, config }) => refineEmail(email, config, extractor)),
		);
		refined += results.filter(Boolean).length;
	}
	return { refined, skipped: false };
}

async function refineEmail(
	email: StoredEmail,
	config: BankSenderConfig,
	extractor: Extractor,
): Promise<boolean> {
	let transaction: ParsedBankTransaction | null;
	try {
		transaction = await extractor.extract(toBankEmail(email));
	} catch (error) {
		// Left uncached so the next sync retries it.
		console.error("[ai] bank email refinement failed:", error);
		return false;
	}

	const hash = await hashEmailId(email.id);
	const regexParsed = parseBankEmail(toBankEmail(email)).transaction !== null;
	await withTransaction(async (tx) => {
		await saveAiParse(email.id, transaction, tx);
		if (transaction)
			await applyAiResult(hash, transaction, config, regexParsed, tx);
	});
	return true;
}

// The regex row is the baseline. AI overwrites a pending row entirely, but an
// accepted row only gets its name, since its amount and date are already in the
// budget. An email the regex missed becomes a new pending row. Rows the user
// typed (or an SMS absorbed into) are never changed here.
async function applyAiResult(
	hash: string,
	transaction: ParsedBankTransaction,
	config: BankSenderConfig,
	regexParsed: boolean,
	executor: Executor,
) {
	const existing = await executor
		.select({ status: transactions.status, source: transactions.source })
		.from(transactions)
		.where(eq(transactions.external_hash, hash))
		.get();
	if (existing && existing.source !== "email") return;

	if (!existing) {
		// A message the regex read but has no row was absorbed, rejected or predates
		// the account, so it must not become a second row.
		if (regexParsed || (await isRejectedImport(hash, executor))) return;
		await executor
			.insert(transactions)
			.values({
				id: crypto.randomUUID(),
				account_id: await resolveAccountId(config, executor),
				...transactionFields(transaction),
				source: "email",
				external_hash: hash,
				status: "pending",
			})
			.run();
	} else if (existing.status === "pending") {
		await executor
			.update(transactions)
			.set(transactionFields(transaction))
			.where(eq(transactions.external_hash, hash))
			.run();
	} else {
		await executor
			.update(transactions)
			.set({ notes: transaction.description })
			.where(eq(transactions.external_hash, hash))
			.run();
	}
}
