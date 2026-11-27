import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { ParsedBankTransaction } from "@/lib/bank-parsers/types";
import { db, type Executor } from "@/lib/db";
import { gmail_messages } from "@/lib/db/schema";
import type { ProcessedEmail } from "./imap";

// Messages already stored with a body; anything else is (re)downloaded.
export async function getStoredEmailIds(
	executor: Executor = db,
): Promise<Set<string>> {
	return new Set(
		(
			await executor
				.select({ id: gmail_messages.id })
				.from(gmail_messages)
				.where(ne(gmail_messages.body_text, ""))
				.all()
		).map((row) => row.id),
	);
}

export async function upsertEmails(
	emails: ProcessedEmail[],
	executor: Executor = db,
): Promise<void> {
	if (emails.length === 0) return;

	for (const email of emails) {
		await executor
			.insert(gmail_messages)
			.values({
				id: email.id,
				thread_id: email.threadId,
				from: email.from,
				subject: email.subject,
				date: email.date,
				internal_date: email.internalDate,
				snippet: email.snippet,
				body_text: email.bodyText,
				received_at: new Date().toISOString(),
			})
			.onConflictDoUpdate({
				target: gmail_messages.id,
				set: {
					thread_id: email.threadId,
					from: email.from,
					subject: email.subject,
					date: email.date,
					internal_date: email.internalDate,
					snippet: email.snippet,
					body_text: email.bodyText,
				},
			})
			.run();
	}
}

// Every stored message, processed or not - the import re-derives transactions
// from scratch instead of trusting the processed flag.
export async function getAllEmails(
	executor: Executor = db,
): Promise<(typeof gmail_messages.$inferSelect)[]> {
	return await executor.select().from(gmail_messages).all();
}

export async function markEmailsProcessed(
	ids: string[],
	executor: Executor = db,
): Promise<void> {
	if (ids.length === 0) return;
	for (const id of ids) {
		await executor
			.update(gmail_messages)
			.set({ processed: true })
			.where(and(eq(gmail_messages.id, id)))
			.run();
	}
}

// Every stored message the AI pass has not answered yet. A failed model call
// leaves the column null, so it is retried on the next sync.
export async function getEmailsMissingAiParse(
	executor: Executor = db,
): Promise<(typeof gmail_messages.$inferSelect)[]> {
	return await executor
		.select()
		.from(gmail_messages)
		.where(isNull(gmail_messages.ai_parse))
		.all();
}

export async function saveAiParse(
	id: string,
	transaction: ParsedBankTransaction | null,
	executor: Executor = db,
): Promise<void> {
	await executor
		.update(gmail_messages)
		.set({ ai_parse: JSON.stringify({ transaction }) })
		.where(eq(gmail_messages.id, id))
		.run();
}
