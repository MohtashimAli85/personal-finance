import { UserError } from "@/lib/user-error";

export async function pickCategory(
	_text: string,
	_names: [string, ...string[]],
): Promise<string | null> {
	throw new UserError(
		"AI category picking is not available in the Tauri app yet.",
	);
}
