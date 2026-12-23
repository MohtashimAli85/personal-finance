"use client";

import TransactionCategorySheet from "@/components/transactions/transaction-category-sheet";
import type { QuickAddReviewState } from "./use-quick-add-review";

export default function ReviewCategorySheet({
	review,
	open,
}: {
	review: QuickAddReviewState;
	open: boolean;
}) {
	const picked =
		review.pickingIndex === null
			? undefined
			: review.drafts[review.pickingIndex];

	return (
		<TransactionCategorySheet
			open={open}
			onOpenChange={(next) => {
				if (!next) review.closePicker();
			}}
			value={picked?.categoryId ?? undefined}
			onChange={review.chooseFromSheet}
		/>
	);
}
