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

export class MailAuthError extends Error {}

export async function verifyCredentials(): Promise<void> {
	throw new MailAuthError("Mail sync isn't available in this app yet.");
}

export async function fetchNewEmails(): Promise<ProcessedEmail[]> {
	throw new Error("Mail sync isn't available in this app yet.");
}
