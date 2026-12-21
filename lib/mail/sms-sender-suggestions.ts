import { isNotice, POSTED } from "@/lib/bank-parsers/helpers";
import type { SenderSuggestion } from "@/lib/mail/sender-suggestions";
import type { SmsMessage } from "@/lib/mail/sms-inbox";

const AMOUNT = /(pkr|rs\.?|₨)\s?[\d,]+(\.\d+)?/i;
const MOVEMENT = /\b(debit|credit|transfer|withdraw|paid|received|deduct)/i;
const PROMO_WORD =
	/^(offers?|sales?|discounts?|deals?|gb|mb|bundles?|packages?|promos?|wins?|free)$/;
const TELECOM = new Set(["telenor", "jazz", "zong", "ufone", "warid", "onic"]);
const MIN_ALERTS = 2;
const LIMIT = 8;

const nameWords = (address: string) =>
	address.toLowerCase().match(/[a-z]+/g) ?? [];

const isPromoSender = (address: string) =>
	nameWords(address).some((word) => PROMO_WORD.test(word));

const isTelecomSender = (address: string) =>
	nameWords(address).some((word) => TELECOM.has(word));

function countsAsAlert(sms: SmsMessage): boolean {
	if (!AMOUNT.test(sms.body) || !MOVEMENT.test(sms.body)) return false;
	return !isNotice({ subject: null, body: sms.body });
}

export function rankSmsSenderSuggestions(
	messages: SmsMessage[],
): SenderSuggestion[] {
	const counts = new Map<string, number>();
	for (const sms of messages) {
		if (!countsAsAlert(sms)) continue;
		if (isPromoSender(sms.address)) continue;
		if (isTelecomSender(sms.address) && !POSTED.test(sms.body)) continue;
		const sender = sms.address.trim().toLowerCase();
		counts.set(sender, (counts.get(sender) ?? 0) + 1);
	}
	return [...counts]
		.filter(([, count]) => count >= MIN_ALERTS)
		.sort(([, a], [, b]) => b - a)
		.slice(0, LIMIT)
		.map(([email, count]) => ({
			email,
			accountName: email.toUpperCase(),
			count,
		}));
}
