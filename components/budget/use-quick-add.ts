"use client";

import { type FormEvent, type RefObject, useRef, useState } from "react";
import {
	bulkDeleteTransactions,
	quickAddTransaction,
} from "@/app/actions/transaction/mutations";
import { useStore } from "@/context/store-context";
import type { Feedback } from "@/hooks/use-action-feedback";
import { splitQuickAddEntries } from "@/lib/quick-add/split";
import { REGION_EXAMPLES } from "@/lib/region";

export interface QuickAdded {
	id: string;
	amount: number;
	deposit: boolean;
	category: string;
	account: string;
	date: string;
}

export type QuickAddFailure = { text: string; message: string };

export type QuickAddProgress = { current: number; total: number };

export function useQuickAdd(options?: {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = options?.open ?? internalOpen;
	const [text, setText] = useState("");
	const [added, setAdded] = useState<QuickAdded[]>([]);
	const [failed, setFailed] = useState<QuickAddFailure[]>([]);
	const [progress, setProgress] = useState<QuickAddProgress | null>(null);
	const [isPending, setIsPending] = useState(false);
	const [feedback, setFeedback] = useState<Feedback>(null);
	const [undoingIds, setUndoingIds] = useState<Set<string>>(new Set());
	const [undoingAll, setUndoingAll] = useState(false);
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const submitIdRef = useRef(0);
	const region = useStore((state) => state.region.region);
	const placeholder = `${REGION_EXAMPLES[region ?? "pk"].quickAdd} yesterday`;

	const focusTextarea = () => {
		requestAnimationFrame(() => textareaRef.current?.focus());
	};

	const clear = () => setFeedback(null);

	const changeText = (value: string) => {
		setText(value);
		clear();
	};

	const changeOpen = (value: boolean) => {
		if (options?.onOpenChange) options.onOpenChange(value);
		else setInternalOpen(value);
		if (!value) {
			submitIdRef.current += 1;
			clear();
			setAdded([]);
			setFailed([]);
			setProgress(null);
			setIsPending(false);
		}
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!text.trim() || isPending) return;
		let entries: string[];
		try {
			entries = splitQuickAddEntries(text);
		} catch (error) {
			setFeedback({
				tone: "error",
				text:
					error instanceof Error
						? error.message
						: "Could not add transactions.",
			});
			return;
		}
		if (entries.length === 0) return;
		setAdded([]);
		setFailed([]);
		clear();
		const submitId = ++submitIdRef.current;
		setIsPending(true);
		void (async () => {
			const allAdded: QuickAdded[] = [];
			const allFailed: QuickAddFailure[] = [];
			for (let i = 0; i < entries.length; i++) {
				if (submitIdRef.current !== submitId) return;
				setProgress({ current: i + 1, total: entries.length });
				try {
					const result = await quickAddTransaction(entries[i]);
					if (!result.success) {
						allFailed.push({
							text: entries[i],
							message: result.message ?? "Could not add this transaction.",
						});
						continue;
					}
					const payload = result.payload as unknown as {
						added: QuickAdded[];
						failed: QuickAddFailure[];
					};
					allAdded.push(...payload.added);
					allFailed.push(...payload.failed);
				} catch (error) {
					allFailed.push({
						text: entries[i],
						message:
							error instanceof Error
								? error.message
								: "Could not add this transaction.",
					});
				}
			}
			if (submitIdRef.current !== submitId) return;
			setProgress(null);
			setAdded(allAdded);
			setFailed(allFailed);
			setText(allFailed.map((entry) => entry.text).join("\n"));
			setIsPending(false);
			focusTextarea();
		})();
	};

	const undoIds = async (ids: string[]) => {
		const result = await bulkDeleteTransactions(ids);
		if (!result.success) return false;
		setAdded((current) => current.filter((entry) => !ids.includes(entry.id)));
		focusTextarea();
		return true;
	};

	const undoEntry = (id: string) => {
		setUndoingIds((current) => new Set(current).add(id));
		void undoIds([id]).finally(() => {
			setUndoingIds((current) => {
				const next = new Set(current);
				next.delete(id);
				return next;
			});
		});
	};

	const undoAll = () => {
		const ids = added.map((entry) => entry.id);
		if (ids.length === 0) return;
		setUndoingAll(true);
		void undoIds(ids).finally(() => setUndoingAll(false));
	};

	return {
		open,
		setOpen: changeOpen,
		text,
		placeholder,
		setText: changeText,
		inputRef: textareaRef as RefObject<HTMLTextAreaElement | null>,
		error: feedback?.tone === "error" ? feedback : null,
		isPending,
		progress,
		submit,
		added,
		failed,
		undoEntry,
		undoAll,
		isUndoing: (id: string) => undoingIds.has(id),
		isUndoingAll: undoingAll,
	};
}
