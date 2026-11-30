import { installedLocalModel, localModelPath } from "@/lib/local-ai/model-file";
import { promptLocalModel } from "@/lib/local-ai/session";
import {
	parseQuickAddCategoryResult,
	QUICK_ADD_CATEGORY_SYSTEM,
	quickAddCategoryPrompt,
	quickAddCategorySchema,
} from "./category-prompt";
import { pickCloudCategory } from "./pick-category-cloud";

/** Returns the category name an AI picked for `text`, or null when no AI is
 * set up. A cloud key is preferred; otherwise the on-device model answers. */
export async function pickCategory(
	text: string,
	names: [string, ...string[]],
): Promise<string | null> {
	const cloud = await pickCloudCategory(text, names);
	if (cloud !== undefined) return cloud;

	const local = installedLocalModel();
	if (!local) return null;
	const answer = await promptLocalModel(localModelPath(local), {
		system: QUICK_ADD_CATEGORY_SYSTEM,
		prompt: quickAddCategoryPrompt(text, names),
		schema: quickAddCategorySchema(names),
	});
	return parseQuickAddCategoryResult(answer, names);
}
