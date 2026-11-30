import { generateText, tool } from "ai";
import { z } from "zod";
import { createFallbackModel } from "@/lib/ai/fallback";
import { availableModels } from "@/lib/ai/models";
import {
	QUICK_ADD_CATEGORY_SYSTEM,
	quickAddCategoryPrompt,
} from "./category-prompt";

/** Returns the category a cloud model picked, null when it picked none, or
 * undefined when no cloud key is set up. */
export async function pickCloudCategory(
	text: string,
	names: [string, ...string[]],
): Promise<string | null | undefined> {
	const models = await availableModels();
	if (models.length === 0) return undefined;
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
