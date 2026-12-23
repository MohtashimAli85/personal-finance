import { invoke } from "@tauri-apps/api/core";
import {
	parseQuickAddCategoryResult,
	QUICK_ADD_CATEGORY_SYSTEM,
	quickAddCategoryPrompt,
	quickAddCategorySchema,
} from "@/lib/quick-add/category-prompt";
import { configuredProviders } from "@/lib/settings";
import { UserError } from "@/lib/user-error";
import { readyLocalModelId } from "../lib/local-model";

export async function pickCategory(
	text: string,
	names: [string, ...string[]],
): Promise<string | null> {
	if ((await configuredProviders()).length > 0) {
		const { pickCloudCategory } = await import(
			"@/lib/quick-add/pick-category-cloud"
		);
		const cloud = await pickCloudCategory(text, names);
		if (cloud !== undefined) return cloud;
	}
	const modelId = await readyLocalModelId();
	if (!modelId) return null;
	let raw: string;
	try {
		raw = await invoke<string>("llm_complete_json", {
			modelId,
			system: QUICK_ADD_CATEGORY_SYSTEM,
			prompt: quickAddCategoryPrompt(text, names),
			schema: quickAddCategorySchema(names),
			maxTokens: 64,
			timeoutMs: 30_000,
		});
	} catch (error) {
		if (error instanceof UserError) throw error;
		const message = error instanceof Error ? error.message : String(error);
		if (message.toLowerCase().includes("not downloaded")) return null;
		throw new UserError(
			"The on-device model couldn't pick a category. Try naming a category.",
		);
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new UserError(
			"The on-device model couldn't pick a category. Try naming a category.",
		);
	}
	return parseQuickAddCategoryResult(parsed, names);
}
