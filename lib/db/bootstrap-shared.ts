import { and, asc, eq, ne, sql } from "drizzle-orm";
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
	await executor
		.update(category_group)
		.set({
			is_income: sql`CASE WHEN lower(${category_group.name}) = 'income' THEN 1 ELSE 0 END`,
		})
		.where(
			sql`lower(${category_group.name}) = 'income' OR ${category_group.is_income} = 1`,
		)
		.run();

	const incomeGroups = await executor
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.orderBy(asc(category_group.id))
		.all();

	if (incomeGroups.length > 1) {
		const keepId = incomeGroups[0]?.id;
		await executor
			.update(category_group)
			.set({ is_income: false })
			.where(
				and(eq(category_group.is_income, true), ne(category_group.id, keepId)),
			)
			.run();
	}

	if (incomeGroups.length === 0) {
		const incomeGroupId = uid();
		await executor
			.insert(category_group)
			.values({
				id: incomeGroupId,
				name: "Income",
				sort_order: 9999,
				is_income: true,
			})
			.run();

		const existingIncomeCategory = await executor
			.select({ id: categories.id })
			.from(categories)
			.where(sql`lower(${categories.name}) = 'income'`)
			.get();

		if (!existingIncomeCategory) {
			await executor
				.insert(categories)
				.values({
					id: uid(),
					name: "Income",
					group_id: incomeGroupId,
					sort_order: 1,
				})
				.run();
		}
	}

	const allGroups = await executor
		.select({ id: category_group.id, is_income: category_group.is_income })
		.from(category_group)
		.orderBy(asc(category_group.sort_order), asc(category_group.id))
		.all();

	let sortOrder = 1;
	for (const group of allGroups) {
		if (group.is_income) continue;
		await executor
			.update(category_group)
			.set({ sort_order: sortOrder })
			.where(eq(category_group.id, group.id))
			.run();
		sortOrder += 1;
	}

	const incomeGroup = await executor
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.limit(1)
		.get();
	if (incomeGroup) {
		await executor
			.update(category_group)
			.set({ sort_order: 9999 })
			.where(eq(category_group.id, incomeGroup.id))
			.run();
	}

	const groupsWithCategories = await executor
		.select({ id: category_group.id })
		.from(category_group)
		.orderBy(asc(category_group.id))
		.all();

	for (const group of groupsWithCategories) {
		const groupCategories = await executor
			.select({ id: categories.id })
			.from(categories)
			.where(and(eq(categories.group_id, group.id)))
			.orderBy(
				asc(categories.sort_order),
				asc(categories.name),
				asc(categories.id),
			)
			.all();

		let categoryOrder = 1;
		for (const category of groupCategories) {
			await executor
				.update(categories)
				.set({ sort_order: categoryOrder })
				.where(eq(categories.id, category.id))
				.run();
			categoryOrder += 1;
		}
	}
}

export async function bootstrapDatabase(executor: Executor = db) {
	await backfillEmailTransactionHashes(executor);
	await normalizeCategoryGroupState(executor);
	await ensureIncomeGroupTrigger(executor);
}
