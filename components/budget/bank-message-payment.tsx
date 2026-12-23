"use client";

import TransactionCategoryRow from "@/components/transactions/transaction-category-row";
import { dayLabel } from "@/lib/date";
import DraftAmountInput from "./draft-amount-input";
import DraftRemoveButton from "./draft-remove-button";
import type { QuickAddReviewState, ReviewDraft } from "./use-quick-add-review";

export default function BankMessagePayment({
	draft,
	index,
	review,
	saving,
	onRemove,
}: {
	draft: ReviewDraft;
	index: number;
	review: QuickAddReviewState;
	saving: boolean;
	onRemove: () => void;
}) {
	const name = draft.notes ?? draft.text;

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<p className="line-clamp-2 text-lg font-semibold break-words">
						{name}
					</p>
					<p className="text-sm text-muted-foreground">
						{dayLabel(draft.date)}
						{draft.income && (
							<span className="font-medium text-positive"> · Money in</span>
						)}
					</p>
				</div>
				{review.drafts.length > 1 && (
					<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
				)}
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
