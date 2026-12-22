import { like } from "drizzle-orm";
import { importEmailTransactions } from "@/lib/bank-import";
import { db, withTransaction } from "@/lib/db";
import { gmail_messages } from "@/lib/db/schema";
import {
	type BankSenderConfig,
	getEnabledBankSenderConfigs,
	matchSenderConfig,
} from "@/lib/mail/bank-sender-config";
import { upsertEmails } from "@/lib/mail/gmail-store";
import type { SmsMessage } from "@/lib/mail/sms-inbox";
import { smsToProcessedEmail } from "@/lib/mail/sms-messages";
import { recordBankSyncAt } from "@/lib/mail/sync-state";
import { UserError } from "@/lib/user-error";

async function storedSmsRows(configs: BankSenderConfig[]) {
	const rows = await db
		.select()
		.from(gmail_messages)
		.where(like(gmail_messages.id, "sms:%"))
		.all();
	return rows.filter((row) => matchSenderConfig(row.from, configs));
}

export async function syncSmsTransactions(messages: SmsMessage[]) {
	const configs = await getEnabledBankSenderConfigs();
	if (configs.length === 0) {
		throw new UserError(
			"No bank sender added yet. Add your bank's SMS sender below.",
		);
	}

	const matched = messages.filter((sms) =>
		matchSenderConfig(sms.address, configs),
	);
	await withTransaction((tx) =>
		upsertEmails(matched.map(smsToProcessedEmail), tx),
	);

	const stored = await storedSmsRows(configs);
	const { inserted, skipped, failedToParse, beforeStart, alreadyRecorded } =
		await importEmailTransactions(stored, configs);

	await recordBankSyncAt(Date.now());
	return { inserted, skipped, failedToParse, beforeStart, alreadyRecorded };
}
