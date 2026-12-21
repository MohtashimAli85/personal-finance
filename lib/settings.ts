import { eq, inArray } from "drizzle-orm";
import { API_KEY_ENV_VARS } from "@/lib/ai/labels";
import { db, type Executor, withTransaction } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";
import type { Profile } from "@/lib/profile-schema";
import {
	applyMoneyLocale,
	REGIONS,
	type Region,
	type RegionSettings,
} from "@/lib/region";
import {
	canStoreSecrets,
	deleteSecret,
	getSecret,
	setSecret,
} from "@/lib/secret-store";
import { getSetting, setSetting } from "@/lib/settings-store";
import { createStarterBudget } from "@/lib/starter-budget";

export { getSetting, setSetting };

export const AI_PROVIDERS = ["groq", "gemini", "anthropic", "openai"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export type ApiKeySource = "env" | "stored" | "unreadable" | "none";

const settingKey = (provider: AiProvider) => `${provider}_api_key`;

export const isAiProvider = (value: unknown): value is AiProvider =>
	AI_PROVIDERS.includes(value as AiProvider);

async function resolveApiKey(
	provider: AiProvider,
	executor: Executor = db,
): Promise<{ source: ApiKeySource; key: string | null }> {
	const env = (
		globalThis as {
			process?: { env?: Record<string, string | undefined> };
		}
	).process?.env;
	const fromEnv = env?.[API_KEY_ENV_VARS[provider]]?.trim();
	if (fromEnv) return { source: "env", key: fromEnv };

	try {
		const stored = await getSecret(settingKey(provider), executor);
		if (!stored) return { source: "none", key: null };
		return { source: "stored", key: stored };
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
	return { canStore: canStoreSecrets(), providers };
}

export async function storeApiKey(provider: AiProvider, apiKey: string) {
	await setSecret(settingKey(provider), apiKey);
}

export async function removeApiKey(provider: AiProvider) {
	await deleteSecret(settingKey(provider));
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

const REGION_KEY = "region";
const CURRENCY_KEY = "currency";
const ONBOARDING_KEY = "onboarding_completed_at";

export async function getRegionSettings(
	executor: Executor = db,
): Promise<RegionSettings> {
	const rows = await executor
		.select({ key: app_settings.key, value: app_settings.value })
		.from(app_settings)
		.where(
			inArray(app_settings.key, [REGION_KEY, CURRENCY_KEY, ONBOARDING_KEY]),
		)
		.all();
	const values = new Map(rows.map((row) => [row.key, row.value]));
	return {
		region: REGIONS.find((value) => value === values.get(REGION_KEY)) ?? null,
		currency: values.get(CURRENCY_KEY) ?? null,
		onboardingDone: values.has(ONBOARDING_KEY),
	};
}

export async function storeOnboarding(input: {
	region: Region | null;
	currency: string | null;
}) {
	const { region, currency } = input;
	await withTransaction(async (tx) => {
		if (region && currency) {
			await setSetting(REGION_KEY, region, tx);
			await setSetting(CURRENCY_KEY, currency, tx);
		}
		await setSetting(ONBOARDING_KEY, new Date().toISOString(), tx);
	});
	if (currency) applyMoneyLocale(currency);
	await createStarterBudget((await getRegionSettings()).region);
}
