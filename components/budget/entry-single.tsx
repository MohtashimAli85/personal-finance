"use client";

import AccountCombobox from "@/components/accounts/account-combobox";
import { SHEET_SELECT } from "@/components/transactions/transaction-cells";
import { useStore } from "@/context/store-context";
import EntryFee from "./entry-fee";
import EntryFields from "./entry-fields";
import EntryQuote from "./entry-quote";
import type { EntryWords } from "./entry-words";
import ReviewCategorySheet from "./review-category-sheet";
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
	const severalAccounts = useStore((state) => state.accounts.length > 1);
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
				<EntryFields key={first.key} draft={first} index={0} review={review} />
			)}
			{severalAccounts && (
				<AccountCombobox
					aria-label="Account"
					value={first.accountId ?? undefined}
					label={first.accountName ?? undefined}
					onChange={review.setAllAccounts}
					className={`${SHEET_SELECT} shrink-0`}
					showTrigger
				/>
			)}
			{feeIndex >= 0 && (
				<>
					<EntryFee
						draft={drafts[feeIndex]}
						saving={saving}
						onPick={() => review.openPicker(feeIndex)}
						onRemove={() => quickAdd.removeDraft(feeIndex)}
					/>
					<ReviewCategorySheet
						review={review}
						open={review.pickingIndex === feeIndex}
					/>
				</>
			)}
		</>
	);
}
