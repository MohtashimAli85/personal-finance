import "server-only";
import { inArray } from "drizzle-orm";
import { db, withTransaction } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { getSetting, setSetting } from "@/lib/settings";
import { UserError } from "@/lib/user-error";

const EMAIL_KEY = "mail_email";
const PASSWORD_KEY = "mail_app_password";

export interface MailCredentials {
	email: string;
	appPassword: string;
}

export interface MailStatus {
	configured: boolean;
	email: string | null;
}

export async function getMailStatus(): Promise<MailStatus> {
	const email = await getSetting(EMAIL_KEY);
	return {
		configured: Boolean(email && (await getSetting(PASSWORD_KEY))),
		email,
	};
}

export async function getMailCredentials(): Promise<MailCredentials | null> {
	const email = await getSetting(EMAIL_KEY);
	const password = await getSetting(PASSWORD_KEY);
	if (!email || !password) return null;
	try {
		return { email, appPassword: decryptSecret(password) };
	} catch {
		throw new UserError(
			"Your saved Gmail app password can't be read with this app's encryption key. Disconnect and connect Gmail again.",
		);
	}
}

export async function storeMailCredentials({
	email,
	appPassword,
}: MailCredentials) {
	await withTransaction(async (tx) => {
		await setSetting(EMAIL_KEY, email, tx);
		await setSetting(PASSWORD_KEY, encryptSecret(appPassword), tx);
	});
}

export async function clearMailCredentials() {
	await db
		.delete(app_settings)
		.where(inArray(app_settings.key, [EMAIL_KEY, PASSWORD_KEY]))
		.run();
}
