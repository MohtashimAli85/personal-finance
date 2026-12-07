export interface ProcessedEmail {
	id: string;
	threadId: string;
	from: string | null;
	subject: string | null;
	date: string | null;
	internalDate: string | null;
	snippet: string;
	bodyText: string;
}

export class MailAuthError extends Error {
	constructor() {
		super(
			"Gmail rejected the email or app password. Check them, or create a new app password.",
		);
		this.name = "MailAuthError";
	}
}

export function stripHtml(html: string): string {
	return html
		.replace(/<style[\s\S]*?<\/style>/gi, "")
		.replace(/<script[\s\S]*?<\/script>/gi, "")
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<[^>]+>/g, " ")
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/\s{2,}/g, " ")
		.trim();
}

// Gmail's X-GM-MSGID arrives in decimal; the Gmail API used the same number in
// hex, and imported transactions are de-duplicated by that hex id.
export const toGmailId = (id: string | undefined) =>
	id && /^\d+$/.test(id) ? BigInt(id).toString(16) : (id ?? "");

export interface SenderCandidate {
	name: string | null;
	address: string;
}

export const SENDER_CANDIDATE_LIMIT = 250;

// Gmail search syntax: braces mean OR. Recent mail that reads like a
// transaction alert, skipping the promotions and social tabs.
export const SENDER_CANDIDATE_QUERY =
	"newer_than:1y -category:promotions -category:social {debited credited debit transaction IBFT withdrawal}";
