"use client";

import QuickAddResult from "./quick-add-result";
import type { QuickAdd } from "./use-bank-message-sheet";

export default function BankMessageResult({
	quickAdd,
}: {
	quickAdd: QuickAdd;
}) {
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
