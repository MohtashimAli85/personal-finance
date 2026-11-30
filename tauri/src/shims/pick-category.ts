import { invoke } from "@tauri-apps/api/core";
import {
	parseQuickAddCategoryResult,
	QUICK_ADD_CATEGORY_SYSTEM,
	quickAddCategoryPrompt,
	quickAddCategorySchema,
} from "@/lib/quick-add/category-prompt";
import { pickCloudCategory } from "@/lib/quick-add/pick-category-cloud";
import { UserError } from "@/lib/user-error";

type ModelState =
	| { status: "not_downloaded" }
	| { status: "downloading"; bytesDownloaded: number; totalBytes: number }
	| { status: "ready" }
	| { status: "loaded" };

type ModelStatus = {
	id: string;
	state: ModelState;
};

type LlmStatus = {
	models: ModelStatus[];
};

const NOT_DOWNLOADED_MESSAGE =
	"Download the on-device model in Settings to match categories automatically.";

function isReady(state: ModelState) {
	return state.status === "ready" || state.status === "loaded";
}

async function readyModelId() {
	let status: LlmStatus;
	try {
		status = await invoke<LlmStatus>("llm_status");
	} catch {
		throw new UserError(NOT_DOWNLOADED_MESSAGE);
	}
	const model = status.models.find((m) => isReady(m.state));
	if (model) return model.id;
	throw new UserError(NOT_DOWNLOADED_MESSAGE);
}

export async function pickCategory(
	text: string,
	names: [string, ...string[]],
): Promise<string | null> {
	const cloud = await pickCloudCategory(text, names);
	if (cloud !== undefined) return cloud;
	const modelId = await readyModelId();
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
		if (message.toLowerCase().includes("not downloaded")) {
			throw new UserError(NOT_DOWNLOADED_MESSAGE);
		}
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
