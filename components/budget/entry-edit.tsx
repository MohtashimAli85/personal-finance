"use client";

import TransactionCategoryChips from "@/components/transactions/transaction-category-chips";
import { useStore } from "@/context/store-context";
import { dayLabel } from "@/lib/date";
import DraftAmountInput from "./draft-amount-input";
import EntryAccount from "./entry-account";
import { draftName } from "./quick-add-review-logic";
import type { QuickAddReviewState, ReviewDraft } from "./use-quick-add-review";

export default function EntryEdit({
	draft,
	index,
	review,
	onAccount,
}: {
	draft: ReviewDraft;
	index: number;
	review: QuickAddReviewState;
	onAccount: (accountId: string) => void;
}) {
	const severalAccounts = useStore((state) => state.accounts.length > 1);

	return (
		<>
			<div className="flex flex-col gap-2 text-center">
				<p className="line-clamp-2 text-base font-medium break-words">
					{draftName(draft)}
				</p>
				<p className="text-sm text-muted-foreground">
					{dayLabel(draft.date)}
					{draft.income && <span className="text-positive"> · Money in</span>}
				</p>
				{draft.alreadyAdded && (
					<p className="text-sm text-warning">
						Already added. Save only if this is a second payment.
					</p>
				)}
				<DraftAmountInput
					className="h-16 shrink-0 rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 text-center text-5xl font-semibold tabular-nums focus-visible:border-ring focus-visible:ring-0 md:h-16 md:text-5xl dark:bg-transparent"
					amount={draft.amount}
					onChange={(value) => review.setAmount(index, value)}
				/>
			</div>
			<TransactionCategoryChips
				flat
				direction={draft.income ? "received" : "spent"}
				value={draft.categoryId ?? undefined}
				onChange={(id) => id && review.setCategory(index, id)}
				onMore={() => review.openPicker(index)}
			/>
			{severalAccounts && (
				<EntryAccount value={draft.accountId} onChange={onAccount} />
			)}
		</>
	);
}
