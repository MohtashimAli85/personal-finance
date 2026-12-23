"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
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
	return (
		<div className="flex flex-col gap-2 rounded-md bg-muted/50 p-2.5 text-sm">
			<ul className="flex flex-col gap-1.5 md:max-h-[30vh] md:overflow-y-auto">
				{review.drafts.map((draft, index) => (
					<QuickAddDraftRow
						key={draft.key}
						draft={draft}
						saving={saving}
						onRemove={() => onRemove(index)}
						onCategory={(categoryId) => review.setCategory(index, categoryId)}
						onAccount={(accountId) => review.setAccount(index, accountId)}
						onAmount={(value) => review.setAmount(index, value)}
					/>
				))}
			</ul>
			<Button
				type="button"
				onClick={onSave}
				disabled={saving || !review.saveState.canSave}
			>
				{saving && <Spinner />}
				{review.saveState.label}
			</Button>
		</div>
	);
}
