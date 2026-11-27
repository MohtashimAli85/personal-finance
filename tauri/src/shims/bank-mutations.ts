import { z } from "zod";
import { clearMailCredentials } from "@/lib/mail/credentials";
import { serverAction } from "@/lib/server-action";

export const connectMail = serverAction(
	z.object({
		email: z.string(),
		appPassword: z.string(),
	}),
	async () => {
		return {
			success: false,
			message: "Mail sync isn't available in this app yet.",
		};
	},
);

export const disconnectMail = serverAction(z.void(), async () => {
	await clearMailCredentials();
});
