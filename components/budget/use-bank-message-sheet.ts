"use client";

import { type FormEvent, useState } from "react";
import { bankMessageStage } from "./quick-add-review-logic";
import type { useQuickAdd } from "./use-quick-add";

export type QuickAdd = ReturnType<typeof useQuickAdd>;

export function useBankMessageSheet(quickAdd: QuickAdd, startTyping: boolean) {
	const [focusBox, setFocusBox] = useState(startTyping);
	const results = quickAdd.added.length + quickAdd.failed.length;
	const stage = bankMessageStage(quickAdd.review.drafts.length, results);

	const read = (event: FormEvent) => {
		setFocusBox(false);
		quickAdd.submit(event);
	};

	const writeAgain = (text: string) => {
		setFocusBox(true);
		quickAdd.startOver(text);
	};

	return { stage, hasResult: results > 0, focusBox, read, writeAgain };
}
