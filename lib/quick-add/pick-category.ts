import { generateText, tool } from "ai";
import { z } from "zod";
import { createFallbackModel } from "@/lib/ai/fallback";
import { availableModels } from "@/lib/ai/models";
import { installedLocalModel, localModelPath } from "@/lib/local-ai/model-file";
import { promptLocalModel } from "@/lib/local-ai/session";
import {
	parseQuickAddCategoryResult,
	QUICK_ADD_CATEGORY_SYSTEM,
	quickAddCategoryPrompt,
	quickAddCategorySchema,
} from "./category-prompt";

/** Returns the category name an AI picked for `text`, or null when no AI is
 * set up. A cloud key is preferred; otherwise the on-device model answers. */
export async function pickCategory(
	text: string,
	names: [string, ...string[]],
): Promise<string | null> {
	const models = await availableModels();
	if (models.length > 0) {
		const inputSchema = z.object({ category: z.enum(names) });
		const { toolCalls } = await generateText({
			model: createFallbackModel(models),
			system: QUICK_ADD_CATEGORY_SYSTEM,
			prompt: quickAddCategoryPrompt(text, names),
			tools: {
				addTransaction: tool({
					description: "Add the transaction under one budget category",
					inputSchema,
				}),
			},
			toolChoice: "required",
		});
		return inputSchema.safeParse(toolCalls[0]?.input).data?.category ?? null;
	}

	const local = installedLocalModel();
	if (!local) return null;
	const answer = await promptLocalModel(localModelPath(local), {
		system: QUICK_ADD_CATEGORY_SYSTEM,
		prompt: quickAddCategoryPrompt(text, names),
		schema: quickAddCategorySchema(names),
	});
	return parseQuickAddCategoryResult(answer, names);
}
