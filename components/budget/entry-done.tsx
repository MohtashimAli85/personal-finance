"use client";

import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import EntryLayout from "./entry-layout";
import EntryResult from "./entry-result";
import { PLAIN_BUTTON, PRIMARY_BUTTON } from "./entry-styles";
import type { EntryWords } from "./entry-words";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryDone({
	quickAdd,
	words,
	onDone,
	onAddAnother,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	onDone: () => void;
	onAddAnother: () => void;
}) {
	return (
		<EntryLayout
			title={quickAdd.added.length > 0 ? "Saved" : "Not saved"}
			description={words.description}
			footer={
				<>
					<Button type="button" className={PRIMARY_BUTTON} onClick={onDone}>
						Done
					</Button>
					<Button
						type="button"
						variant="ghost"
						className={`h-11 ${PLAIN_BUTTON}`}
						onClick={onAddAnother}
					>
						Add another
					</Button>
				</>
			}
		>
			<EntryResult quickAdd={quickAdd} />
			<FeedbackText feedback={quickAdd.error} />
		</EntryLayout>
	);
}
