import { z } from "zod";
import {
	clearMailCredentials,
	storeMailCredentials,
} from "@/lib/mail/credentials";
import { MailAuthError, verifyCredentials } from "@/lib/mail/imap";
import { serverAction } from "@/lib/server-action";
import { UserError } from "@/lib/user-error";

export const connectMail = serverAction(
	z.object({
		email: z
			.string()
			.trim()
			.toLowerCase()
			.pipe(z.email("Enter a valid email address.")),
		appPassword: z
			.string()
			.transform((value) => value.replace(/\s/g, ""))
			.pipe(z.string().min(1, "Enter the app password from Google.")),
	}),
	async (credentials) => {
		try {
			await verifyCredentials(credentials);
		} catch (error) {
			throw new UserError(
				error instanceof MailAuthError
					? error.message
					: error instanceof Error
						? error.message
						: "Couldn't reach Gmail. Check your connection and that IMAP is enabled.",
			);
		}
		await storeMailCredentials(credentials);
		return { success: true, message: "Gmail connected." };
	},
);

export const disconnectMail = serverAction(z.void(), async () => {
	await clearMailCredentials();
});
