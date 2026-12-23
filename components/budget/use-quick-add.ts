"use client";

import { type FormEvent, type RefObject, useRef, useState } from "react";
import {
	previewBankMessage,
	previewQuickAdd,
	saveQuickAdd,
} from "@/app/actions/transaction/mutations";
import { useStore } from "@/context/store-context";
import type { Feedback } from "@/hooks/use-action-feedback";
import type { QuickAddDraft } from "@/lib/quick-add/add";
import { REGION_EXAMPLES } from "@/lib/region";
import { removedCount, textAfterRemoval } from "./quick-add-review-logic";
import { useQuickAddReview } from "./use-quick-add-review";
import { useQuickAddUndo } from "./use-quick-add-undo";

export interface QuickAdded {
	id: string;
	amount: number;
	deposit: boolean;
	category: string;
	account: string;
	date: string;
}

export type QuickAddFailure = { text: string; message: string };

const errorText = (error: unknown, fallback: string) =>
	error instanceof Error ? error.message : fallback;

export function useQuickAdd(options?: {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	bankMessage?: boolean;
}) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = options?.open ?? internalOpen;
	const [text, setTextValue] = useState("");
	const [added, setAdded] = useState<QuickAdded[]>([]);
	const [failed, setFailed] = useState<QuickAddFailure[]>([]);
	const [feedback, setFeedback] = useState<Feedback>(null);
	const [previewing, setPreviewing] = useState(false);
	const [saving, setSaving] = useState(false);
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const previewRunRef = useRef(0);
	const saveRunRef = useRef(0);
	const review = useQuickAddReview();
	const region = useStore((state) => state.region.region);
	const examples = REGION_EXAMPLES[region ?? "pk"];
	const placeholder = `${examples.quickAddByName}\n500 petrol yesterday\n${examples.quickAdd}`;

	const focusTextarea = () => {
		if (options?.bankMessage) return;
		requestAnimationFrame(() => textareaRef.current?.focus());
	};

	const clear = () => setFeedback(null);

	const setText = (value: string) => {
		setTextValue(value);
		clear();
		review.clear();
		previewRunRef.current += 1;
		setPreviewing(false);
	};

	const undo = useQuickAddUndo({
		added,
		setAdded,
		onUndone: focusTextarea,
	});

	const changeOpen = (value: boolean) => {
		if (options?.onOpenChange) options.onOpenChange(value);
		else setInternalOpen(value);
		if (!value) {
			if (options?.bankMessage) setTextValue("");
			previewRunRef.current += 1;
			saveRunRef.current += 1;
			clear();
			setAdded([]);
			setFailed([]);
			setPreviewing(false);
			setSaving(false);
			review.clear();
		}
	};

	const preview = (value: string, bankMessage: boolean) => {
		clear();
		setAdded([]);
		setFailed([]);
		const runId = ++previewRunRef.current;
		setPreviewing(true);
		void (async () => {
			try {
				const result = bankMessage
					? await previewBankMessage(value)
					: await previewQuickAdd(value);
				if (previewRunRef.current !== runId) return;
				if (result.success) {
					const payload = result.payload as unknown as {
						drafts: QuickAddDraft[];
					};
					review.show(payload.drafts);
				} else {
					setFeedback({
						tone: "error",
						text: result.message ?? "Could not read these entries.",
					});
				}
			} catch (error) {
				if (previewRunRef.current === runId) {
					setFeedback({
						tone: "error",
						text: errorText(error, "Could not read these entries."),
					});
				}
			} finally {
				if (previewRunRef.current === runId) setPreviewing(false);
			}
		})();
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!text.trim() || previewing || saving) return;
		preview(text, options?.bankMessage ?? false);
	};

	const removeDraft = (index: number) => {
		const draft = review.drafts[index];
		if (!draft) return;
		const remaining = review.drafts.length - removedCount(review.drafts, index);
		review.remove(index);
		setTextValue(textAfterRemoval(text, draft, remaining));
	};

	const startOver = (value: string) => {
		setText(value);
		setAdded([]);
		setFailed([]);
	};

	const readBankMessage = (message: string) => {
		setTextValue(message);
		review.clear();
		preview(message, true);
	};

	const save = () => {
		const { saveable, unsaved } = review;
		if (saveable.length === 0 || previewing || saving) return;
		const entries = saveable.map((draft) => ({
			text: draft.text,
			categoryId: draft.categoryId,
			accountId: draft.accountId,
			amount: draft.amount,
			learn: draft.picked,
			bankMessage: draft.bankMessage,
			bankFee: draft.bankFee,
			date: draft.date,
		}));
		const runId = ++saveRunRef.current;
		setSaving(true);
		clear();
		void (async () => {
			try {
				const result = await saveQuickAdd({ entries });
				if (saveRunRef.current !== runId) return;
				if (result.success) {
					const payload = result.payload as unknown as {
						added: QuickAdded[];
						failed: QuickAddFailure[];
					};
					setAdded(payload.added);
					setFailed(payload.failed);
					review.replace(unsaved);
					// A bank message can hold a saved row too, so Send must not draft it again.
					setTextValue(
						unsaved
							.filter((draft) => !draft.bankMessage)
							.map((draft) => draft.text)
							.join("\n"),
					);
					focusTextarea();
				} else {
					setFeedback({
						tone: "error",
						text: result.message ?? "Could not add these transactions.",
					});
				}
			} catch (error) {
				if (saveRunRef.current === runId) {
					setFeedback({
						tone: "error",
						text: errorText(error, "Could not add these transactions."),
					});
				}
			} finally {
				if (saveRunRef.current === runId) setSaving(false);
			}
		})();
	};

	return {
		open,
		setOpen: changeOpen,
		text,
		placeholder,
		setText,
		inputRef: textareaRef as RefObject<HTMLTextAreaElement | null>,
		error: feedback?.tone === "error" ? feedback : null,
		isPending: previewing || saving,
		isSaving: saving,
		submit,
		readBankMessage,
		startOver,
		removeDraft,
		save,
		review,
		added,
		failed,
		...undo,
	};
}
