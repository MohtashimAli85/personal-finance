"use client";

import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import EntryEditStep from "./entry-edit-step";
import EntryLayout from "./entry-layout";
import EntryList from "./entry-list";
import EntryResult from "./entry-result";
import EntrySingle from "./entry-single";
import { PRIMARY_BUTTON } from "./entry-styles";
import type { EntryWords } from "./entry-words";
import { paymentCount } from "./quick-add-review-logic";
import ReviewCategorySheet from "./review-category-sheet";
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
	const editing = review.editingIndex >= 0;
	const Entries = paymentCount(review.drafts) > 1 ? EntryList : EntrySingle;
	useBackClose(editing, review.closeEditor);

	return (
		<>
			{editing ? (
				<EntryEditStep quickAdd={quickAdd} words={words} />
			) : (
				<EntryLayout
					title="Check and save"
					description={words.description}
					footer={
						<>
							<FeedbackText feedback={quickAdd.error} />
							<Button
								type="button"
								className={PRIMARY_BUTTON}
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
			)}
			<ReviewCategorySheet
				review={review}
				open={review.pickingIndex !== null}
			/>
		</>
	);
}
