import { asc, eq, sql } from "drizzle-orm";
import { parseBankEmail } from "@/lib/bank-email-parse";
import { db, type Executor, withTransaction } from "@/lib/db";
import { CREATE_INCOME_GROUP_TRIGGER } from "@/lib/db/income-trigger";
import {
	app_settings,
	categories,
	category_group,
	gmail_messages,
	transactions,
} from "@/lib/db/schema";

const uid = () => crypto.randomUUID();

const sha256Hex = async (value: string) => {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(value),
	);
	return Array.from(new Uint8Array(digest))
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
};

export async function ensureIncomeGroupTrigger(executor: Executor = db) {
	await executor.run(sql.raw(CREATE_INCOME_GROUP_TRIGGER));
}

const EMAIL_HASH_BACKFILL_KEY = "email_hash_backfill_done";

const messageIdHash = (id: string) => sha256Hex(id);

async function rekeyEmailTransactions(executor: Executor) {
	const emailRows = await executor
		.select({
			id: gmail_messages.id,
			from: gmail_messages.from,
			subject: gmail_messages.subject,
			date: gmail_messages.date,
			body_text: gmail_messages.body_text,
		})
		.from(gmail_messages)
		.all();
	if (emailRows.length === 0) return;

	const txRows = await executor
		.select()
		.from(transactions)
		.where(eq(transactions.source, "email"))
		.all();
	if (txRows.length === 0) return;

	const emailHashes = new Set(
		await Promise.all(emailRows.map((row) => messageIdHash(row.id))),
	);
	const legacyRows = txRows.filter(
		(row) => !row.external_hash || !emailHashes.has(row.external_hash),
	);
	if (legacyRows.length === 0) return;

	const claimed = new Set(
		txRows
			.map((row) => row.external_hash)
			.filter((hash): hash is string => Boolean(hash)),
	);
	const byFacts = new Map<string, string[]>();
	for (const row of emailRows) {
		const parsed = parseBankEmail({
			from: row.from,
			subject: row.subject,
			body: row.body_text ?? "",
			receivedAt: row.date,
		}).transaction;
		if (!parsed) continue;
		const hash = await messageIdHash(row.id);
		if (claimed.has(hash)) continue;
		const key = `${parsed.date}|${Math.round(parsed.amount * 100)}|${parsed.type}`;
		const bucket = byFacts.get(key);
		if (bucket) bucket.push(hash);
		else byFacts.set(key, [hash]);
	}

	let rekeyed = 0;
	for (const row of legacyRows) {
		const type = row.payment != null ? "expense" : "income";
		const amount = row.payment ?? row.deposit ?? 0;
		const key = `${row.date}|${amount}|${type}`;
		const bucket = byFacts.get(key);
		const hash = bucket?.shift();
		if (!hash) continue;

		await executor
			.update(transactions)
			.set({ external_hash: hash })
			.where(eq(transactions.id, row.id))
			.run();
		rekeyed += 1;
	}

	if (rekeyed > 0) {
		console.log(`Re-keyed ${rekeyed} imported transaction(s) to message ids.`);
	}
}

export async function backfillEmailTransactionHashes(executor: Executor = db) {
	const done = await executor
		.select({ key: app_settings.key })
		.from(app_settings)
		.where(eq(app_settings.key, EMAIL_HASH_BACKFILL_KEY))
		.get();
	if (done) return;
	await withTransaction(async (tx) => {
		await rekeyEmailTransactions(tx);
		await tx
			.insert(app_settings)
			.values({ key: EMAIL_HASH_BACKFILL_KEY, value: new Date().toISOString() })
			.run();
	});
}

export async function normalizeCategoryGroupState(executor: Executor = db) {
	const [groups, cats] = await Promise.all([
		executor
			.select({
				id: category_group.id,
				sort_order: category_group.sort_order,
				is_income: category_group.is_income,
				named_income: sql<number>`lower(${category_group.name}) = 'income'`,
			})
			.from(category_group)
			.orderBy(asc(category_group.sort_order), asc(category_group.id))
			.all(),
		executor
			.select({
				id: categories.id,
				group_id: categories.group_id,
				sort_order: categories.sort_order,
				named_income: sql<number>`lower(${categories.name}) = 'income'`,
			})
			.from(categories)
			.orderBy(
				asc(categories.sort_order),
				asc(categories.name),
				asc(categories.id),
			)
			.all(),
	]);

	const incomeId = groups
		.filter((group) => group.named_income)
		.map((group) => group.id)
		.sort()[0];
	const writes: ((tx: Executor) => unknown)[] = [];
	const updateGroup = (
		id: string,
		values: Partial<typeof category_group.$inferInsert>,
	) =>
		writes.push((tx) =>
			tx
				.update(category_group)
				.set(values)
				.where(eq(category_group.id, id))
				.run(),
		);

	// Flags are cleared first: only one group may be flagged at a time.
	for (const group of groups) {
		if (group.is_income && group.id !== incomeId) {
			updateGroup(group.id, { is_income: false });
		}
	}

	if (!incomeId) {
		const incomeGroupId = uid();
		writes.push((tx) =>
			tx
				.insert(category_group)
				.values({
					id: incomeGroupId,
					name: "Income",
					sort_order: 9999,
					is_income: true,
				})
				.run(),
		);
		if (!cats.some((category) => category.named_income)) {
			writes.push((tx) =>
				tx
					.insert(categories)
					.values({
						id: uid(),
						name: "Income",
						group_id: incomeGroupId,
						sort_order: 1,
					})
					.run(),
			);
		}
	}

	let groupOrder = 0;
	for (const group of groups) {
		const isIncome = group.id === incomeId;
		const sortOrder = isIncome ? 9999 : ++groupOrder;
		if (group.sort_order !== sortOrder || (isIncome && !group.is_income)) {
			updateGroup(group.id, { sort_order: sortOrder, is_income: isIncome });
		}
	}

	const categoryOrders = new Map(groups.map((group) => [group.id, 0]));
	for (const category of cats) {
		const previous = categoryOrders.get(category.group_id ?? "");
		if (previous === undefined) continue;
		const sortOrder = previous + 1;
		categoryOrders.set(category.group_id ?? "", sortOrder);
		if (category.sort_order === sortOrder) continue;
		writes.push((tx) =>
			tx
				.update(categories)
				.set({ sort_order: sortOrder })
				.where(eq(categories.id, category.id))
				.run(),
		);
	}

	if (writes.length === 0) return;
	await withTransaction(async (tx) => {
		for (const write of writes) await write(tx);
	});
}

export async function bootstrapDatabase(executor: Executor = db) {
	await backfillEmailTransactionHashes(executor);
	await normalizeCategoryGroupState(executor);
	await ensureIncomeGroupTrigger(executor);
}
