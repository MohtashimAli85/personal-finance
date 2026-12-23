"use client";

import { useRef, useState } from "react";
import { useStore } from "@/context/store-context";
import { toCents } from "@/lib/money";
import type { QuickAddDraft } from "@/lib/quick-add/add";
import {
	draftsWithout,
	pickingAfterRemoval,
	saveLabel,
} from "./quick-add-review-logic";

export type ReviewDraft = QuickAddDraft & { picked: boolean; key: number };

export const isSaveable = (draft: ReviewDraft) =>
	draft.categoryId !== null &&
	draft.accountId !== null &&
	draft.amount !== null &&
	draft.amount > 0;

export function useQuickAddReview() {
	const [drafts, setDrafts] = useState<ReviewDraft[]>([]);
	const [pickingIndex, setPickingIndex] = useState<number | null>(null);
	const lastKey = useRef(0);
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
	};

	const clear = () => show([]);

	const remove = (index: number) => {
		setDrafts((current) => draftsWithout(current, index));
		setPickingIndex((current) => pickingAfterRemoval(current, index));
	};

	const update = (index: number, patch: Partial<ReviewDraft>) => {
		setDrafts((current) =>
			current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)),
		);
	};

	const setCategory = (index: number, categoryId: string) => {
		const categoryName =
			groupedCategories
				?.flatMap((group) => group.categories)
				.find((category) => category.id === categoryId)?.name ?? null;
		update(index, { categoryId, categoryName, picked: true });
	};

	const setAccount = (index: number, accountId: string) => {
		const accountName =
			accounts?.find((account) => account.id === accountId)?.name ?? null;
		update(index, { accountId, accountName });
	};

	const setAmount = (index: number, value: string) => {
		update(index, { amount: value === "" ? null : toCents(value) });
	};

	const chooseFromSheet = (categoryId: string) => {
		if (pickingIndex !== null) setCategory(pickingIndex, categoryId);
		setPickingIndex(null);
	};

	const saveable = drafts.filter(isSaveable);

	return {
		drafts,
		saveable,
		unsaved: drafts.filter((draft) => !isSaveable(draft)),
		saveLabel: saveLabel(drafts, saveable.length),
		replace: (next: ReviewDraft[]) => setDrafts(next),
		show,
		clear,
		remove,
		setCategory,
		setAccount,
		setAmount,
		pickingIndex,
		openPicker: setPickingIndex,
		closePicker: () => setPickingIndex(null),
		chooseFromSheet,
	};
}

export type QuickAddReviewState = ReturnType<typeof useQuickAddReview>;
