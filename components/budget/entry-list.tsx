"use client";

import { Button } from "@/components/ui/button";
import { useStore } from "@/context/store-context";
import EntryFee from "./entry-fee";
import EntryRow from "./entry-row";
import type { EntryWords } from "./entry-words";
import { paymentRows } from "./quick-add-review-logic";
import ReviewCategorySheet from "./review-category-sheet";
import SkippedNote from "./skipped-note";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryList({
	quickAdd,
	words,
	onEdit,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	onEdit: () => void;
}) {
	const severalAccounts = useStore((state) => state.accounts.length > 1);
	const { review, isPending: saving } = quickAdd;
	const rows = paymentRows(review.drafts);

	return (
		<>
			<div className="flex items-center justify-between gap-2">
				<p className="text-base font-medium">
					{rows.length} {words.found} found
				</p>
				<Button
					type="button"
					variant="ghost"
					className="h-11 px-3"
					aria-label={words.editLabel}
					disabled={saving}
					onClick={onEdit}
				>
					Edit
				</Button>
			</div>
			<SkippedNote count={review.drafts[0].skipped} />
			<ul className="flex flex-col gap-4">
				{rows.map(({ draft, index, feeIndex }) => (
					<EntryRow
						key={draft.key}
						draft={draft}
						severalAccounts={severalAccounts}
						saving={saving}
						onRemove={() => quickAdd.removeDraft(index)}
						onPick={() => review.openPicker(index)}
						onAccount={(accountId) => review.setAccount(index, accountId)}
						onAmount={(value) => review.setAmount(index, value)}
					>
						{feeIndex >= 0 && (
							<EntryFee
								draft={review.drafts[feeIndex]}
								saving={saving}
								onPick={() => review.openPicker(feeIndex)}
								onRemove={() => quickAdd.removeDraft(feeIndex)}
							/>
						)}
					</EntryRow>
				))}
			</ul>
			<ReviewCategorySheet
				review={review}
				open={review.pickingIndex !== null}
			/>
		</>
	);
}
