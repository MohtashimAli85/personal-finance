"use client";

import EntryEdit from "./entry-edit";
import EntryFee from "./entry-fee";
import EntryQuote from "./entry-quote";
import type { EntryWords } from "./entry-words";
import SkippedNote from "./skipped-note";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntrySingle({
	quickAdd,
	words,
	onEdit,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	onEdit: () => void;
}) {
	const { review, isPending: saving } = quickAdd;
	const { drafts } = review;
	const first = drafts[0];
	const feeIndex = drafts.findIndex((draft) => draft.bankFee);

	return (
		<>
			<EntryQuote
				text={first.bankMessage ? first.text : quickAdd.text}
				editLabel={words.editLabel}
				disabled={saving}
				onEdit={onEdit}
			/>
			<SkippedNote count={first.skipped} />
			{!first.bankFee && (
				<EntryEdit
					key={first.key}
					draft={first}
					index={0}
					review={review}
					onAccount={review.setAllAccounts}
				/>
			)}
			{feeIndex >= 0 && (
				<EntryFee
					draft={drafts[feeIndex]}
					saving={saving}
					onPick={() => review.openPicker(feeIndex)}
					onRemove={() => quickAdd.removeDraft(feeIndex)}
				/>
			)}
		</>
	);
}
