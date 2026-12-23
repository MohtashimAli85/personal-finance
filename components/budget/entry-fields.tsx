"use client";

import TransactionCategoryRow from "@/components/transactions/transaction-category-row";
import { dayLabel } from "@/lib/date";
import DraftAmountInput from "./draft-amount-input";
import { draftName } from "./quick-add-review-logic";
import type { QuickAddReviewState, ReviewDraft } from "./use-quick-add-review";

export default function EntryFields({
	draft,
	index,
	review,
}: {
	draft: ReviewDraft;
	index: number;
	review: QuickAddReviewState;
}) {
	const name = draftName(draft);

	return (
		<div className="flex flex-col gap-3">
			<div>
				<p className="line-clamp-2 text-lg font-semibold break-words">{name}</p>
				<p className="text-sm text-muted-foreground">
					{dayLabel(draft.date)}
					{draft.income && (
						<span className="font-medium text-positive"> · Money in</span>
					)}
				</p>
			</div>
			{draft.alreadyAdded && (
				<p className="text-sm text-warning">
					Already added. Save only if this is a second payment.
				</p>
			)}
			<DraftAmountInput
				className="h-14 shrink-0 text-3xl font-semibold tabular-nums"
				amount={draft.amount}
				onChange={(value) => review.setAmount(index, value)}
			/>
			<TransactionCategoryRow
				direction={draft.income ? "received" : "spent"}
				value={draft.categoryId ?? undefined}
				onChange={(id) => id && review.setCategory(index, id)}
				open={review.pickingIndex === index}
				onOpenChange={(open) =>
					open ? review.openPicker(index) : review.closePicker()
				}
			/>
		</div>
	);
}
