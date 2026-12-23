"use client";

import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import EntryLayout from "./entry-layout";
import EntryList from "./entry-list";
import EntryResult from "./entry-result";
import EntrySingle from "./entry-single";
import type { EntryWords } from "./entry-words";
import { paymentRows } from "./quick-add-review-logic";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryCheck({
	quickAdd,
	words,
	hasResult,
	onEdit,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	hasResult: boolean;
	onEdit: () => void;
}) {
	const { review, isPending: saving } = quickAdd;
	const several = paymentRows(review.drafts).length > 1;
	const Entries = several ? EntryList : EntrySingle;

	return (
		<EntryLayout
			title="Check and save"
			description={words.description}
			footer={
				<>
					<FeedbackText feedback={quickAdd.error} />
					<Button
						type="button"
						className="h-12 w-full"
						disabled={saving || !review.saveState.canSave}
						onClick={quickAdd.save}
					>
						{saving && <Spinner />}
						{review.saveState.label}
					</Button>
				</>
			}
		>
			{hasResult && <EntryResult quickAdd={quickAdd} />}
			<Entries quickAdd={quickAdd} words={words} onEdit={onEdit} />
		</EntryLayout>
	);
}
