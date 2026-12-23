"use client";

import { Button } from "@/components/ui/button";
import EntryEdit from "./entry-edit";
import EntryLayout from "./entry-layout";
import { PLAIN_BUTTON, PRIMARY_BUTTON } from "./entry-styles";
import type { EntryWords } from "./entry-words";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryEditStep({
	quickAdd,
	words,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
}) {
	const { review, isPending: saving } = quickAdd;
	const index = review.editingIndex;
	const draft = review.drafts[index];

	return (
		<EntryLayout
			title={words.editTitle}
			description={words.description}
			footer={
				<>
					<Button
						type="button"
						className={PRIMARY_BUTTON}
						onClick={review.closeEditor}
					>
						Done
					</Button>
					<Button
						type="button"
						variant="ghost"
						className={`h-11 text-destructive hover:text-destructive ${PLAIN_BUTTON}`}
						disabled={saving}
						onClick={() => quickAdd.removeDraft(index)}
					>
						Remove
					</Button>
				</>
			}
		>
			<EntryEdit
				key={draft.key}
				draft={draft}
				index={index}
				review={review}
				onAccount={(accountId) => review.setAccount(index, accountId)}
			/>
		</EntryLayout>
	);
}
