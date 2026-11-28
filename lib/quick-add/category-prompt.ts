export const QUICK_ADD_CATEGORY_SYSTEM =
	"You file a personal finance transaction. Pick the one budget category that fits what the user describes best. Use only the categories listed.";

export function quickAddCategoryPrompt(text: string, names: string[]) {
	return `Categories: ${names.join(", ")}\nTransaction: ${text}`;
}

export function quickAddCategorySchema(names: [string, ...string[]]) {
	return {
		type: "object",
		additionalProperties: false,
		required: ["category"],
		properties: {
			category: { type: "string", enum: names },
		},
	} as const;
}

export function parseQuickAddCategoryResult(
	value: unknown,
	names: string[],
): string | null {
	if (!value || typeof value !== "object") return null;
	const category = (value as { category?: unknown }).category;
	return typeof category === "string" && names.includes(category)
		? category
		: null;
}
