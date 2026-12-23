import { splitQuickAddEntries } from "@/lib/quick-add/split";
import type { ReviewDraft } from "./use-quick-add-review";

export const isSaveable = (draft: ReviewDraft) =>
	draft.categoryId !== null &&
	draft.accountId !== null &&
	draft.amount !== null &&
	draft.amount > 0;

export function saveState(drafts: ReviewDraft[]) {
	const total = drafts.length;
	const count = drafts.filter(isSaveable).length;
	const bankMessage = drafts.some((draft) => draft.bankMessage);
	const canSave = bankMessage ? count === total : count > 0;
	if (!canSave) return { canSave, label: missingLabel(drafts) };
	if (bankMessage || total === 1) return { canSave, label: "Save" };
	if (count === total) return { canSave, label: `Save all ${count}` };
	return { canSave, label: `Save ${count} of ${total}` };
}

function missingLabel(drafts: ReviewDraft[]) {
	const draft = drafts.find((item) => !isSaveable(item));
	if (!draft) return "Save";
	if ((draft.amount ?? 0) <= 0) return "Enter an amount";
	if (draft.categoryId === null) return "Pick a category";
	return "Choose an account";
}

export function bankMessageStage(drafts: number, results: number) {
	if (drafts > 0) return "check";
	return results > 0 ? "done" : "paste";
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
