"use client";

import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import EntryLayout from "./entry-layout";
import EntryResult from "./entry-result";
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
					<Button type="button" className="h-12 w-full" onClick={onDone}>
						Done
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-12 w-full"
						onClick={onAddAnother}
					>
						{words.again}
					</Button>
				</>
			}
		>
			<EntryResult quickAdd={quickAdd} />
			<FeedbackText feedback={quickAdd.error} />
		</EntryLayout>
	);
}
