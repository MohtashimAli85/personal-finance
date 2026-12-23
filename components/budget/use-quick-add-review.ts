"use client";

import { useRef, useState } from "react";
import { useStore } from "@/context/store-context";
import { toCents } from "@/lib/money";
import type { QuickAddDraft } from "@/lib/quick-add/add";
import {
	draftsWithout,
	incomeAfterPick,
	isSaveable,
	pickingAfterRemoval,
	removedCount,
	returnsToList,
	saveState,
} from "./quick-add-review-logic";
import { useEntryEditor } from "./use-entry-editor";

export type ReviewDraft = QuickAddDraft & { picked: boolean; key: number };

export function useQuickAddReview() {
	const [drafts, setDrafts] = useState<ReviewDraft[]>([]);
	const [pickingIndex, setPickingIndex] = useState<number | null>(null);
	const lastKey = useRef(0);
	const editor = useEntryEditor();
	const groupedCategories = useStore((state) => state.groupedCategories);
	const accounts = useStore((state) => state.accounts);

	const show = (next: QuickAddDraft[]) => {
		setDrafts(
			next.map((draft) => {
				lastKey.current += 1;
				return { ...draft, picked: false, key: lastKey.current };
			}),
		);
		setPickingIndex(null);
		editor.resetEditor();
	};

	const clear = () => show([]);

	const remove = (index: number) => {
		const count = removedCount(drafts, index);
		setDrafts((current) => draftsWithout(current, index));
		editor.closeEditor();
		setPickingIndex((current) => pickingAfterRemoval(current, index, count));
	};

	const update = (index: number, patch: Partial<ReviewDraft>) => {
		setDrafts((current) =>
			current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)),
		);
	};

	const setCategory = (index: number, categoryId: string) => {
		const group = groupedCategories?.find((item) =>
			item.categories.some((category) => category.id === categoryId),
		);
		const categoryName =
			group?.categories.find((category) => category.id === categoryId)?.name ??
			null;
		const draft = drafts[index];
		if (draft?.key === editor.editingKey && returnsToList(draft)) {
			editor.closeEditor();
		}
		setDrafts((current) =>
			current.map((draft, i) =>
				i === index
					? {
							...draft,
							categoryId,
							categoryName,
							picked: true,
							income: incomeAfterPick(draft, !!group?.is_income),
						}
					: draft,
			),
		);
	};

	const setAccount = (index: number, accountId: string) => {
		const accountName =
			accounts?.find((account) => account.id === accountId)?.name ?? null;
		const count = removedCount(drafts, index);
		setDrafts((current) =>
			current.map((draft, i) =>
				i >= index && i < index + count
					? { ...draft, accountId, accountName }
					: draft,
			),
		);
	};

	const setAllAccounts = (accountId: string) => {
		drafts.forEach((_, index) => {
			setAccount(index, accountId);
		});
	};

	const setAmount = (index: number, value: string) => {
		update(index, { amount: value === "" ? null : toCents(value) });
	};

	const chooseFromSheet = (categoryId: string) => {
		if (pickingIndex !== null) setCategory(pickingIndex, categoryId);
		setPickingIndex(null);
	};

	return {
		drafts,
		saveable: drafts.filter(isSaveable),
		unsaved: drafts.filter((draft) => !isSaveable(draft)),
		saveState: saveState(drafts),
		replace: (next: ReviewDraft[]) => setDrafts(next),
		show,
		clear,
		remove,
		setCategory,
		setAccount,
		setAllAccounts,
		setAmount,
		pickingIndex,
		openPicker: setPickingIndex,
		closePicker: () => setPickingIndex(null),
		chooseFromSheet,
		editingIndex: drafts.findIndex((draft) => draft.key === editor.editingKey),
		returnKey: editor.returnKey,
		openEditor: editor.openEditor,
		closeEditor: editor.closeEditor,
	};
}

export type QuickAddReviewState = ReturnType<typeof useQuickAddReview>;
