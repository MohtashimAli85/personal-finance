"use client";

import QuickAddResult from "./quick-add-result";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryResult({ quickAdd }: { quickAdd: QuickAdd }) {
	return (
		<QuickAddResult
			className="max-h-none shrink-0 overflow-visible"
			added={quickAdd.added}
			failed={quickAdd.failed}
			onUndo={quickAdd.undoEntry}
			onUndoAll={quickAdd.undoAll}
			isUndoing={quickAdd.isUndoing}
			isUndoingAll={quickAdd.isUndoingAll}
		/>
	);
}
