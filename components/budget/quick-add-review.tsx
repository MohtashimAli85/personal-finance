"use client";

import TransactionCategorySheet from "@/components/transactions/transaction-category-sheet";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
import QuickAddDraftRow from "./quick-add-draft-row";
import type { QuickAddReviewState } from "./use-quick-add-review";

export default function QuickAddReview({
	review,
	saving,
	onSave,
	onRemove,
}: {
	review: QuickAddReviewState;
	saving: boolean;
	onSave: () => void;
	onRemove: (index: number) => void;
}) {
	const isMobile = useIsMobile();
	const picked =
		review.pickingIndex === null
			? undefined
			: review.drafts[review.pickingIndex];

	return (
		<div className="flex flex-col gap-2 rounded-md bg-muted/50 p-2.5 text-sm">
			<ul className="flex flex-col gap-1.5 md:max-h-[30vh] md:overflow-y-auto">
				{review.drafts.map((draft, index) => (
					<QuickAddDraftRow
						key={draft.key}
						draft={draft}
						isMobile={isMobile}
						saving={saving}
						onRemove={() => onRemove(index)}
						onPick={() => review.openPicker(index)}
						onCategory={(categoryId) => review.setCategory(index, categoryId)}
						onAccount={(accountId) => review.setAccount(index, accountId)}
						onAmount={(value) => review.setAmount(index, value)}
					/>
				))}
			</ul>
			<Button
				type="button"
				className="max-md:h-12"
				onClick={onSave}
				disabled={saving || !review.saveState.canSave}
			>
				{saving && <Spinner />}
				{review.saveState.label}
			</Button>
			{isMobile && (
				<TransactionCategorySheet
					open={review.pickingIndex !== null}
					onOpenChange={(open) => {
						if (!open) review.closePicker();
					}}
					value={picked?.categoryId ?? undefined}
					onChange={review.chooseFromSheet}
				/>
			)}
		</div>
	);
}
