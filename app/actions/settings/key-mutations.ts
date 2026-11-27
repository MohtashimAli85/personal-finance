"use server";

import { z } from "zod";
import { canStoreSecrets } from "@/lib/secret-store";
import { serverAction } from "@/lib/server-action";
import { AI_PROVIDERS, removeApiKey, storeApiKey } from "@/lib/settings";
import { UserError } from "@/lib/user-error";

const provider = z.enum(AI_PROVIDERS, { error: "Unknown provider." });

export const saveApiKey = serverAction(
	z.object({
		provider,
		apiKey: z
			.string()
			.trim()
			.min(20, "That doesn't look like an API key.")
			.max(300, "That doesn't look like an API key.")
			.regex(/^\S+$/, "That doesn't look like an API key."),
	}),
	async ({ provider, apiKey }) => {
		if (!canStoreSecrets()) {
			throw new UserError(
				"No encryption key is configured, so API keys can't be stored securely. Set APP_SECRET_KEY (see README).",
			);
		}
		await storeApiKey(provider, apiKey);
		return { success: true, message: "API key saved." };
	},
);

export const clearApiKey = serverAction(provider, async (name) => {
	await removeApiKey(name);
	return { success: true, message: "API key removed." };
});
