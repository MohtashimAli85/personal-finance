import { eq } from "drizzle-orm";
import { withTransaction } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";
import {
	deleteSecret,
	getSecret,
	hasSecret,
	setSecret,
} from "@/lib/secret-store";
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
		configured: Boolean(email && (await hasSecret(PASSWORD_KEY))),
		email,
	};
}

export async function getMailCredentials(): Promise<MailCredentials | null> {
	const email = await getSetting(EMAIL_KEY);
	if (!email) return null;
	let password: string | null;
	try {
		password = await getSecret(PASSWORD_KEY);
	} catch {
		throw new UserError(
			"Your saved Gmail app password can't be read with this app's encryption key. Disconnect and connect Gmail again.",
		);
	}
	if (!password) return null;
	return { email, appPassword: password };
}

export async function storeMailCredentials({
	email,
	appPassword,
}: MailCredentials) {
	await withTransaction(async (tx) => {
		await setSetting(EMAIL_KEY, email, tx);
		await setSecret(PASSWORD_KEY, appPassword, tx);
	});
}

export async function clearMailCredentials() {
	await withTransaction(async (tx) => {
		await tx.delete(app_settings).where(eq(app_settings.key, EMAIL_KEY)).run();
		await deleteSecret(PASSWORD_KEY, tx);
	});
}
