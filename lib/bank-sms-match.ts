import {
	and,
	eq,
	gte,
	inArray,
	isNotNull,
	isNull,
	like,
	lte,
	ne,
} from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { categories, gmail_messages, transactions } from "@/lib/db/schema";
import { hashEmailId } from "@/lib/email-hash";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";

const DAY_MS = 86_400_000;

export type SmsRecord = {
	hash: string;
	accountId: string;
	date: string;
	payment: number | null;
	deposit: number | null;
};

type Candidate = {
	id: string;
	accountId: string | null;
	date: string;
	payment: number | null;
	deposit: number | null;
	source: string;
	hash: string | null;
};

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / DAY_MS;

const dayKey = (day: number) =>
	new Date(day * DAY_MS).toISOString().slice(0, 10);

const bucketKey = (row: {
	accountId: string | null;
	payment: number | null;
	deposit: number | null;
}) =>
	row.payment != null
		? `${row.accountId}|payment|${row.payment}`
		: `${row.accountId}|deposit|${row.deposit}`;

// Hashes of every SMS-derived row, including the "#fee" companion row, so a
// row imported from SMS can be told apart from one imported from email.
async function smsRecordHashes(executor: Executor): Promise<Set<string>> {
	const ids = await executor
		.select({ id: gmail_messages.id })
		.from(gmail_messages)
		.where(like(gmail_messages.id, "sms:%"))
		.all();
	const hashes = await Promise.all(
		ids.flatMap(({ id }) => [hashEmailId(id), hashEmailId(`${id}#fee`)]),
	);
	return new Set(hashes);
}

// A candidate is a live row that no SMS message has absorbed yet. Email rows
// keep their email hash, so they are matched in memory only; a manual row
// takes the SMS hash, which marks it as already matched.
function isCandidate(row: Candidate, smsHashes: Set<string>) {
	if (row.payment == null && row.deposit == null) return false;
	if (!row.hash) return true;
	return row.source === "email" && !smsHashes.has(row.hash);
}

/** Hashes of messages a manual row has absorbed. Those messages are already in
 * the ledger, so nothing should read or rewrite them. */
export async function manualClaimHashes(
	executor: Executor = db,
): Promise<Set<string>> {
	const rows = await executor
		.select({ hash: transactions.external_hash })
		.from(transactions)
		.where(
			and(
				isNotNull(transactions.external_hash),
				ne(transactions.source, "email"),
			),
		)
		.all();
	return new Set(rows.flatMap((row) => (row.hash ? [row.hash] : [])));
}

/**
 * Finds the existing transaction each SMS-derived row describes (same account,
 * same amount and direction, dated within a day) and returns the hashes of the
 * rows that are already recorded. Each existing row absorbs at most one row;
 * closest date wins. A manual row that matches is stamped with the SMS hash so
 * later syncs skip it; an email row is matched again on each sync.
 */
export async function absorbIntoExisting(
	records: SmsRecord[],
	executor: Executor = db,
): Promise<Set<string>> {
	const matched = new Set<string>();
	if (records.length === 0) return matched;

	const days = records.map((record) => dayNumber(record.date));
	const rows = await executor
		.select({
			id: transactions.id,
			accountId: transactions.account_id,
			payment: transactions.payment,
			deposit: transactions.deposit,
			date: transactions.date,
			source: transactions.source,
			hash: transactions.external_hash,
			category: categories.name,
		})
		.from(transactions)
		.leftJoin(categories, eq(transactions.category_id, categories.id))
		.where(
			and(
				isNull(transactions.deleted_at),
				inArray(transactions.account_id, [
					...new Set(records.map((record) => record.accountId)),
				]),
				gte(transactions.date, dayKey(Math.min(...days) - 1)),
				lte(transactions.date, dayKey(Math.max(...days) + 1)),
			),
		)
		.all();

	const smsHashes = await smsRecordHashes(executor);
	const buckets = new Map<string, Candidate[]>();
	for (const row of rows) {
		if (row.category === STARTING_BALANCE_CATEGORY) continue;
		if (!isCandidate(row, smsHashes)) continue;
		const key = bucketKey(row);
		const bucket = buckets.get(key);
		if (bucket) bucket.push(row);
		else buckets.set(key, [row]);
	}

	const pairs: { distance: number; record: number; candidate: Candidate }[] =
		[];
	records.forEach((record, index) => {
		for (const candidate of buckets.get(bucketKey(record)) ?? []) {
			const distance = Math.abs(days[index] - dayNumber(candidate.date));
			if (distance <= 1) pairs.push({ distance, record: index, candidate });
		}
	});
	pairs.sort(
		(a, b) =>
			a.distance - b.distance ||
			records[a.record].hash.localeCompare(records[b.record].hash) ||
			a.candidate.id.localeCompare(b.candidate.id),
	);

	const usedRecords = new Set<number>();
	const usedCandidates = new Set<string>();
	for (const { record, candidate } of pairs) {
		if (usedRecords.has(record) || usedCandidates.has(candidate.id)) continue;
		usedRecords.add(record);
		usedCandidates.add(candidate.id);
		matched.add(records[record].hash);
		if (candidate.source !== "email") {
			await executor
				.update(transactions)
				.set({ external_hash: records[record].hash })
				.where(eq(transactions.id, candidate.id))
				.run();
		}
	}
	return matched;
}
