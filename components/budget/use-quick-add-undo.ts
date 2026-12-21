"use client";

import { useState } from "react";
import { bulkDeleteTransactions } from "@/app/actions/transaction/mutations";
import type { QuickAdded } from "./use-quick-add";

export function useQuickAddUndo({
	added,
	setAdded,
	onUndone,
}: {
	added: QuickAdded[];
	setAdded: (update: (current: QuickAdded[]) => QuickAdded[]) => void;
	onUndone: () => void;
}) {
	const [undoingIds, setUndoingIds] = useState<Set<string>>(new Set());
	const [undoingAll, setUndoingAll] = useState(false);

	const undoIds = async (ids: string[]) => {
		const result = await bulkDeleteTransactions(ids);
		if (!result.success) return false;
		setAdded((current) => current.filter((entry) => !ids.includes(entry.id)));
		onUndone();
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
		undoEntry,
		undoAll,
		isUndoing: (id: string) => undoingIds.has(id),
		isUndoingAll: undoingAll,
	};
}
