"use client";

import BankMessageCheck from "./bank-message-check";
import BankMessageDone from "./bank-message-done";
import BankMessagePaste from "./bank-message-paste";
import { type QuickAdd, useBankMessageSheet } from "./use-bank-message-sheet";

export default function BankMessageSheet({
	quickAdd,
	startTyping,
}: {
	quickAdd: QuickAdd;
	startTyping: boolean;
}) {
	const sheet = useBankMessageSheet(quickAdd, startTyping);

	if (sheet.stage === "check")
		return (
			<BankMessageCheck
				quickAdd={quickAdd}
				hasResult={sheet.hasResult}
				onEdit={sheet.writeAgain}
			/>
		);
	if (sheet.stage === "done")
		return (
			<BankMessageDone
				quickAdd={quickAdd}
				onDone={() => quickAdd.setOpen(false)}
				onAddAnother={() => sheet.writeAgain("")}
			/>
		);
	return (
		<BankMessagePaste
			quickAdd={quickAdd}
			autoFocus={sheet.focusBox && quickAdd.open}
			onSubmit={sheet.read}
		/>
	);
}
