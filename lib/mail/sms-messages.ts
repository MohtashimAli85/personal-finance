import type { SmsMessage } from "@/lib/mail/sms-inbox";
import type { ProcessedEmail } from "./processed-email";

export const isSmsId = (id: string) => id.startsWith("sms:");

export function smsToProcessedEmail(sms: SmsMessage): ProcessedEmail {
	const id = `sms:${sms.id}`;
	return {
		id,
		threadId: id,
		from: sms.address,
		subject: null,
		date: new Date(sms.date).toISOString(),
		internalDate: String(sms.date),
		snippet: sms.body.slice(0, 200),
		bodyText: sms.body,
	};
}
