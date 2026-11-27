import { UserError } from "@/lib/user-error";

export async function pickCategory(
	_text: string,
	_names: [string, ...string[]],
): Promise<string | null> {
	throw new UserError(
		'AI category matching isn\'t available in this build yet. Name a category, like "3000 fast food".',
	);
}
