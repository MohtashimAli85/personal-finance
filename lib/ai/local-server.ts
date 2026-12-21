import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { wrapLanguageModel } from "ai";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { localServerFetch } from "@/lib/ai/http-fetch";
import { withTransaction } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";
import { getSetting, setSetting } from "@/lib/settings-store";

const URL_KEY = "local_server_url";
const MODEL_KEY = "local_server_model";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export const LOCAL_SERVER_URL_HINT =
	"Use an address on this computer, such as http://localhost:11434.";

export type LocalServerConfig = { url: string; model: string };

function isLocalHttpUrl(value: string) {
	try {
		const url = new URL(value);
		return (
			url.protocol === "http:" &&
			LOCAL_HOSTS.has(url.hostname) &&
			url.pathname === "/" &&
			!url.search &&
			!url.hash
		);
	} catch {
		return false;
	}
}

export const localServerUrlSchema = z
	.string()
	.trim()
	.transform((value) =>
		value.replace(/\/+$/, "").replace(/\/v1$/, "").replace(/\/+$/, ""),
	)
	.refine(isLocalHttpUrl, LOCAL_SERVER_URL_HINT);

export const localServerConfigSchema = z.object({
	url: localServerUrlSchema,
	model: z.string().trim().min(1, "Choose a model."),
});

export async function getLocalServerConfig(): Promise<LocalServerConfig | null> {
	const [url, model] = await Promise.all([
		getSetting(URL_KEY),
		getSetting(MODEL_KEY),
	]);
	return url && model ? { url, model } : null;
}

export async function storeLocalServerConfig({
	url,
	model,
}: LocalServerConfig) {
	await withTransaction(async (tx) => {
		await setSetting(URL_KEY, url, tx);
		await setSetting(MODEL_KEY, model, tx);
	});
}

export async function removeLocalServerConfig() {
	await withTransaction(async (tx) => {
		await tx
			.delete(app_settings)
			.where(inArray(app_settings.key, [URL_KEY, MODEL_KEY]))
			.run();
	});
}

/** Thinking is always off for local models: it is slower and no more accurate for the coach. */
export function localServerLanguageModel({
	url,
	model,
}: LocalServerConfig): LanguageModelV4 {
	const server = createOpenAI({
		baseURL: `${url}/v1`,
		apiKey: "local",
		fetch: localServerFetch,
	});
	return wrapLanguageModel({
		model: server.chat(model),
		middleware: {
			transformParams: async ({ params }) => ({ ...params, reasoning: "none" }),
		},
	});
}
