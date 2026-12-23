import { splitQuickAddEntries } from "@/lib/quick-add/split";
import { tidyLines } from "@/lib/quick-add/split-bank-messages";
import type { ReviewDraft } from "./use-quick-add-review";

export const draftName = (draft: ReviewDraft) =>
	draft.notes ?? draft.categoryName ?? draft.text;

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
	if (bankMessage) {
		const several = paymentRows(drafts).length > 1;
		return { canSave, label: several ? "Save all" : "Save" };
	}
	if (total === 1) return { canSave, label: "Save" };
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

export function incomeAfterPick(draft: ReviewDraft, incomeCategory: boolean) {
	if (draft.bankMessage) return draft.income;
	return !!draft.incomeText || incomeCategory;
}

export function sheetStage(drafts: number, results: number) {
	if (drafts > 0) return "check";
	return results > 0 ? "done" : "write";
}

export function paymentRows(drafts: ReviewDraft[]) {
	return drafts.flatMap((draft, index) =>
		draft.bankFee
			? []
			: [
					{
						draft,
						index,
						feeIndex: drafts[index + 1]?.bankFee ? index + 1 : -1,
					},
				],
	);
}

export function removedCount(drafts: ReviewDraft[], index: number) {
	return !drafts[index]?.bankFee && drafts[index + 1]?.bankFee ? 2 : 1;
}

export function draftsWithout(drafts: ReviewDraft[], index: number) {
	const end = index + removedCount(drafts, index);
	return drafts.filter((_, i) => i < index || i >= end);
}

export function pickingAfterRemoval(
	pickingIndex: number | null,
	removed: number,
	count = 1,
) {
	if (pickingIndex === null) return null;
	if (pickingIndex < removed) return pickingIndex;
	return pickingIndex < removed + count ? null : pickingIndex - count;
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

function withoutScatteredLines(text: string, message: string) {
	const lines = text.split("\n");
	const [first, ...rest] = message.split("\n");
	const anchor = lines.indexOf(first);
	if (anchor === -1) return text;
	const removed = new Set([anchor]);
	for (const part of rest) {
		const [nearest] = lines
			.flatMap((line, i) => (line === part && !removed.has(i) ? [i] : []))
			.sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor));
		if (nearest !== undefined) removed.add(nearest);
	}
	return lines.filter((_, i) => !removed.has(i)).join("\n");
}

function textWithoutMessage(text: string, message: string) {
	const tidy = `\n${tidyLines(text)}\n`;
	const block = `\n${message}\n`;
	const rest = tidy.includes(block)
		? tidy.replace(block, "\n")
		: withoutScatteredLines(tidy, message);
	return rest.replace(/\n{3,}/g, "\n\n").trim();
}

export function textAfterRemoval(
	text: string,
	removed: ReviewDraft,
	remaining: number,
) {
	if (!removed.bankMessage) return textWithoutEntry(text, removed.text);
	if (remaining === 0) return "";
	return removed.bankFee ? text : textWithoutMessage(text, removed.text);
}
