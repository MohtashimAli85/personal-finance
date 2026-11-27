import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { API_KEY_ENV_VARS } from "@/lib/ai/labels";
import { db, type Executor, withTransaction } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";
import type { Profile } from "@/lib/profile-schema";
import { decryptSecret, encryptSecret, hasSecretKey } from "@/lib/secrets";

export const AI_PROVIDERS = ["groq", "gemini", "anthropic", "openai"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export type ApiKeySource = "env" | "stored" | "unreadable" | "none";

const settingKey = (provider: AiProvider) => `${provider}_api_key`;

export const isAiProvider = (value: unknown): value is AiProvider =>
	AI_PROVIDERS.includes(value as AiProvider);

export async function getSetting(
	key: string,
	executor: Executor = db,
): Promise<string | null> {
	return (
		(
			await executor
				.select({ value: app_settings.value })
				.from(app_settings)
				.where(eq(app_settings.key, key))
				.get()
		)?.value ?? null
	);
}

export async function setSetting(
	key: string,
	value: string,
	executor: Executor = db,
) {
	await executor
		.insert(app_settings)
		.values({ key, value })
		.onConflictDoUpdate({
			target: app_settings.key,
			set: { value, updated_at: sql`(datetime('now'))` },
		})
		.run();
}

const readStored = (provider: AiProvider, executor: Executor = db) =>
	getSetting(settingKey(provider), executor);

async function resolveApiKey(
	provider: AiProvider,
	executor: Executor = db,
): Promise<{ source: ApiKeySource; key: string | null }> {
	const fromEnv = process.env[API_KEY_ENV_VARS[provider]]?.trim();
	if (fromEnv) return { source: "env", key: fromEnv };

	const stored = await readStored(provider, executor);
	if (!stored) return { source: "none", key: null };
	try {
		return { source: "stored", key: decryptSecret(stored) };
	} catch {
		return { source: "unreadable", key: null };
	}
}

export async function getApiKey(provider: AiProvider, executor: Executor = db) {
	return (await resolveApiKey(provider, executor)).key;
}

export async function getApiKeySource(
	provider: AiProvider,
	executor: Executor = db,
) {
	return (await resolveApiKey(provider, executor)).source;
}

export async function configuredProviders(
	executor: Executor = db,
): Promise<AiProvider[]> {
	const providers: AiProvider[] = [];
	for (const provider of AI_PROVIDERS) {
		if (await getApiKey(provider, executor)) providers.push(provider);
	}
	return providers;
}

export interface AiKeyStatus {
	canStore: boolean;
	providers: Record<AiProvider, ApiKeySource>;
}

export async function getAiKeyStatus(
	executor: Executor = db,
): Promise<AiKeyStatus> {
	const providers = {} as Record<AiProvider, ApiKeySource>;
	for (const provider of AI_PROVIDERS) {
		providers[provider] = (await resolveApiKey(provider, executor)).source;
	}
	return { canStore: hasSecretKey(), providers };
}

export async function storeApiKey(provider: AiProvider, apiKey: string) {
	await setSetting(settingKey(provider), encryptSecret(apiKey));
}

export async function removeApiKey(provider: AiProvider) {
	await db
		.delete(app_settings)
		.where(eq(app_settings.key, settingKey(provider)))
		.run();
}

const PROFILE_KEYS: Record<keyof Profile, string> = {
	name: "profile_name",
	about: "profile_about",
	style: "profile_style",
};

export async function getProfile(executor: Executor = db): Promise<Profile> {
	const rows = await executor
		.select({ key: app_settings.key, value: app_settings.value })
		.from(app_settings)
		.where(inArray(app_settings.key, Object.values(PROFILE_KEYS)))
		.all();
	const values = new Map(rows.map((row) => [row.key, row.value]));
	return {
		name: values.get(PROFILE_KEYS.name) ?? "",
		about: values.get(PROFILE_KEYS.about) ?? "",
		style: values.get(PROFILE_KEYS.style) ?? "",
	};
}

export async function storeProfile(profile: Profile) {
	await withTransaction(async (tx) => {
		for (const field of Object.keys(PROFILE_KEYS) as (keyof Profile)[]) {
			const key = PROFILE_KEYS[field];
			const value = profile[field].trim();
			if (!value) {
				await tx.delete(app_settings).where(eq(app_settings.key, key)).run();
				continue;
			}
			await setSetting(key, value, tx);
		}
	});
}

const HOUSE_EXCLUDED_KEY = "house_excluded_categories";

export async function getHouseExcludedCategories(
	executor: Executor = db,
): Promise<string[]> {
	return JSON.parse((await getSetting(HOUSE_EXCLUDED_KEY, executor)) ?? "[]");
}

export async function storeHouseExcludedCategories(ids: string[]) {
	await setSetting(HOUSE_EXCLUDED_KEY, JSON.stringify(ids));
}
