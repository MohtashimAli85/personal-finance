import { splitQuickAddEntries } from "@/lib/quick-add/split";
import type { ReviewDraft } from "./use-quick-add-review";

export function saveLabel(drafts: ReviewDraft[], count: number) {
	const total = drafts.length;
	if (count === 0) {
		const first = drafts[0];
		if (!first) return "Save";
		if ((first.amount ?? 0) <= 0) return "Enter an amount";
		if (first.categoryId === null) return "Pick a category";
		return "Choose an account";
	}
	if (count === total) return total === 1 ? "Save" : `Save all ${count}`;
	return `Save ${count} of ${total}`;
}

export function draftsWithout(drafts: ReviewDraft[], index: number) {
	return drafts.filter((_, i) => i !== index);
}

export function pickingAfterRemoval(
	pickingIndex: number | null,
	removed: number,
) {
	if (pickingIndex === null || pickingIndex === removed) return null;
	return pickingIndex > removed ? pickingIndex - 1 : pickingIndex;
}

export function textWithoutEntry(text: string, entry: string) {
	let removed = false;
	return text
		.split("\n")
		.flatMap((line) => {
			if (removed) return [line];
			const entries = splitQuickAddEntries(line);
			const at = entries.indexOf(entry);
			if (at === -1) return [line];
			removed = true;
			return entries.length === 1 ? [] : entries.filter((_, i) => i !== at);
		})
		.join("\n");
}

export function textAfterRemoval(
	text: string,
	removed: ReviewDraft,
	remaining: number,
) {
	if (removed.bankMessage) return remaining === 0 ? "" : text;
	return textWithoutEntry(text, removed.text);
}
