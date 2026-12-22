import { and, eq, isNotNull, min } from "drizzle-orm";
import { parseBankEmail } from "@/lib/bank-email-parse";
import { cachedAiTransaction } from "@/lib/bank-parsers/ai";
import { BANK_FEE_TITLE, FALLBACK_TITLE } from "@/lib/bank-parsers/helpers";
import type {
	BankEmail,
	ParsedBankTransaction,
} from "@/lib/bank-parsers/types";
import { isRejectedImport } from "@/lib/bank-review";
import { absorbIntoExisting } from "@/lib/bank-sms-match";
import { toDateKey } from "@/lib/date";
import { db, type Executor } from "@/lib/db";
import {
	accounts,
	categories,
	type gmail_messages,
	transactions,
} from "@/lib/db/schema";
import { hashEmailId } from "@/lib/email-hash";
import {
	type BankSenderConfig,
	matchSenderConfig,
} from "@/lib/mail/bank-sender-config";
import { markEmailsProcessed } from "@/lib/mail/gmail-store";
import { isSmsId } from "@/lib/mail/sms-messages";
import { toCents } from "@/lib/money";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";

export { hashEmailId };

// Gives the parser the sender and a usable received date, so an alert whose
// body omits a date can still be dated from the message itself.
export function toBankEmail(
	email: typeof gmail_messages.$inferSelect,
): BankEmail {
	const epoch = Number(email.internal_date);
	return {
		from: email.from,
		subject: email.subject,
		body: email.body_text ?? "",
		receivedAt:
			email.date ??
			(Number.isFinite(epoch) && epoch > 0
				? new Date(epoch).toISOString()
				: null),
	};
}

export function transactionFields(tx: ParsedBankTransaction) {
	const cents = toCents(tx.amount);
	return {
		payment: tx.type === "expense" ? cents : null,
		deposit: tx.type === "income" ? cents : null,
		date: toDateKey(tx.date),
		notes: tx.description,
	};
}

type ImportRecord = { hash: string; accountId: string } & ReturnType<
	typeof transactionFields
>;

function pendingImport({ hash, accountId, ...fields }: ImportRecord) {
	return {
		id: crypto.randomUUID(),
		account_id: accountId,
		...fields,
		source: "email",
		external_hash: hash,
		// Lands in the bank-transactions review queue; it affects neither
		// the budget nor the account balance until accepted.
		status: "pending" as const,
	};
}

// Fallback only - normally every enabled sender config already carries a
// resolved account_id (see lib/mail/bank-sender-config.ts).
export async function resolveAccountId(
	config: BankSenderConfig,
	executor: Executor = db,
): Promise<string> {
	if (config.accountId) return config.accountId;

	const existing = await executor
		.select({ id: accounts.id })
		.from(accounts)
		.where(eq(accounts.name, config.accountName))
		.get();
	if (existing) return existing.id;

	const id = crypto.randomUUID();
	await executor
		.insert(accounts)
		.values({ id, name: config.accountName })
		.run();
	return id;
}

// An opening balance already counts everything before the account started, so
// an older message imported on top of it would be counted twice. The start is
// the date of the starting-balance row, or the account's creation date if it
// was opened at zero.
async function accountStartDates(
	executor: Executor,
): Promise<Map<string, string>> {
	const starts = new Map<string, string>();
	for (const account of await executor
		.select({ id: accounts.id, created_at: accounts.created_at })
		.from(accounts)
		.all()) {
		if (account.created_at) {
			starts.set(account.id, account.created_at.slice(0, 10));
		}
	}
	const openings = await executor
		.select({
			accountId: transactions.account_id,
			date: min(transactions.date),
		})
		.from(transactions)
		.innerJoin(categories, eq(transactions.category_id, categories.id))
		.where(eq(categories.name, STARTING_BALANCE_CATEGORY))
		.groupBy(transactions.account_id)
		.all();
	for (const opening of openings) {
		if (opening.accountId && opening.date) {
			starts.set(opening.accountId, opening.date);
		}
	}
	return starts;
}

// A message from before the account started is covered by the opening balance,
// so it is never reported as one the app failed to read.
function isOnOrAfterStart(
	receivedAt: string | null | undefined,
	startDate: string | undefined,
) {
	if (!startDate) return true;
	return Boolean(receivedAt) && toDateKey(receivedAt) >= startDate;
}

function withSenderTitle(
	tx: ParsedBankTransaction,
	email: typeof gmail_messages.$inferSelect,
): ParsedBankTransaction {
	if (tx.description !== FALLBACK_TITLE || !isSmsId(email.id)) {
		return tx;
	}
	return { ...tx, description: email.from ?? tx.description };
}

// Walks stored emails and materialises any bank transaction not yet recorded.
// Safe to run over already-processed emails: the per-message hash makes it
// idempotent. A cached AI reading wins over the regex one, so a re-import never
// reverts a refined name. With repairDescriptions, an email already imported
// gets the better description in place rather than a duplicate row. An SMS
// that describes a transaction already in the account (typed by hand, quick
// added or imported from email) is counted as alreadyRecorded instead.
export async function importEmailTransactions(
	emails: (typeof gmail_messages.$inferSelect)[],
	configs: BankSenderConfig[],
	{ repairDescriptions = false }: { repairDescriptions?: boolean } = {},
	executor: Executor = db,
): Promise<{
	inserted: number;
	fetched: number;
	skipped: number;
	failedToParse: number;
	beforeStart: number;
	alreadyRecorded: number;
}> {
	const starts = await accountStartDates(executor);
	const hashed = await executor
		.select({
			hash: transactions.external_hash,
			notes: transactions.notes,
			source: transactions.source,
		})
		.from(transactions)
		.where(isNotNull(transactions.external_hash))
		.all();
	// Email rows are known imports. Any other hashed row is a manual row an SMS
	// already absorbed, so that message is recorded and needs no new row.
	const known = new Map(
		hashed
			.filter((row) => row.source === "email" && row.hash)
			.map((row) => [row.hash as string, row.notes] as const),
	);
	const absorbed = new Set(
		hashed
			.filter((row) => row.source !== "email" && row.hash)
			.map((row) => row.hash as string),
	);

	let inserted = 0;
	let fetched = 0;
	let skipped = 0;
	let failedToParse = 0;
	let beforeStart = 0;
	let alreadyRecorded = 0;
	const processedIds: string[] = [];
	const smsQueue: ImportRecord[] = [];

	for (const email of emails) {
		const config = matchSenderConfig(email.from, configs);
		if (!config) continue;

		const startDate = starts.get(config.accountId);
		const bankEmail = toBankEmail(email);
		const outcome = parseBankEmail(bankEmail);
		const tx = cachedAiTransaction(email.ai_parse) ?? outcome.transaction;
		if (!tx) {
			if (
				outcome.failure === "unrecognized-format" &&
				isOnOrAfterStart(bankEmail.receivedAt, startDate)
			) {
				failedToParse += 1;
			}
			continue;
		}
		fetched += 1;
		processedIds.push(email.id);

		if (startDate && toDateKey(tx.date) < startDate) {
			beforeStart += 1;
			continue;
		}

		const rows: { key: string; tx: ParsedBankTransaction }[] = [
			{ key: email.id, tx: withSenderTitle(tx, email) },
		];
		if (tx.fee) {
			rows.push({
				key: `${email.id}#fee`,
				tx: {
					amount: tx.fee,
					date: tx.date,
					type: "expense",
					description: BANK_FEE_TITLE,
				},
			});
		}

		for (const row of rows) {
			const hash = await hashEmailId(row.key);
			if (known.has(hash)) {
				skipped += 1;
				if (repairDescriptions && known.get(hash) !== row.tx.description) {
					await executor
						.update(transactions)
						.set({ notes: row.tx.description })
						.where(
							and(
								eq(transactions.external_hash, hash),
								eq(transactions.source, "email"),
							),
						)
						.run();
				}
				continue;
			}
			if (absorbed.has(hash)) {
				alreadyRecorded += 1;
				continue;
			}
			if (await isRejectedImport(hash, executor)) {
				skipped += 1;
				continue;
			}
			known.set(hash, row.tx.description);

			const fields = transactionFields(row.tx);
			const accountId = await resolveAccountId(config, executor);
			if (isSmsId(email.id)) {
				smsQueue.push({ hash, accountId, ...fields });
				continue;
			}
			await executor
				.insert(transactions)
				.values(pendingImport({ hash, accountId, ...fields }))
				.run();
			inserted += 1;
		}
	}

	const matched = await absorbIntoExisting(smsQueue, executor);
	for (const record of smsQueue) {
		if (matched.has(record.hash)) {
			alreadyRecorded += 1;
			continue;
		}
		await executor.insert(transactions).values(pendingImport(record)).run();
		inserted += 1;
	}

	await markEmailsProcessed(processedIds, executor);
	return {
		inserted,
		fetched,
		skipped,
		failedToParse,
		beforeStart,
		alreadyRecorded,
	};
}
