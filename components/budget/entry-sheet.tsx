"use client";

import EntryCheck from "./entry-check";
import EntryDone from "./entry-done";
import type { EntryWords } from "./entry-words";
import EntryWrite from "./entry-write";
import { type QuickAdd, useEntrySheet } from "./use-entry-sheet";

export default function EntrySheet({
	quickAdd,
	words,
	startTyping,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	startTyping: boolean;
}) {
	const sheet = useEntrySheet(quickAdd, startTyping);

	if (sheet.stage === "check")
		return (
			<EntryCheck
				quickAdd={quickAdd}
				words={words}
				hasResult={sheet.hasResult}
				onEdit={() => sheet.writeAgain(quickAdd.text)}
			/>
		);
	if (sheet.stage === "done")
		return (
			<EntryDone
				quickAdd={quickAdd}
				words={words}
				onDone={() => quickAdd.setOpen(false)}
				onAddAnother={() => sheet.writeAgain("")}
			/>
		);
	return (
		<EntryWrite
			quickAdd={quickAdd}
			words={words}
			autoFocus={sheet.focusBox && quickAdd.open}
			onSubmit={sheet.read}
		/>
	);
}
