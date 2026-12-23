import type { ParsedBankTransaction } from "@/lib/bank-email-parse";
import { parseBankEmail } from "@/lib/bank-email-parse";

// The parser dates a message with no date of its own from receivedAt's UTC
// day. Midday UTC on the user's local day keeps that day right in every zone.
export function readBankMessage(
	text: string,
	localDay: string,
): ParsedBankTransaction | null {
	return parseBankEmail({
		from: null,
		subject: null,
		body: text,
		receivedAt: `${localDay}T12:00:00.000Z`,
		userPicked: true,
	}).transaction;
}
