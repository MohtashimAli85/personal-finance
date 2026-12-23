"use client";

import { Money } from "@/components/money";
import TransactionCategorySheet from "@/components/transactions/transaction-category-sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/tailwindcss/utils";
import DraftRemoveButton from "./draft-remove-button";
import type { QuickAddReviewState, ReviewDraft } from "./use-quick-add-review";

export default function BankMessageFee({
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
		<div
			className={cn(
				"flex shrink-0 items-center gap-1 rounded-lg border pr-1",
				!draft.categoryId && "border-primary",
			)}
		>
			<Button
				type="button"
				variant="ghost"
				className="h-auto min-h-14 min-w-0 flex-1 justify-between gap-3 px-3 text-left"
				disabled={saving}
				onClick={() => review.openPicker(index)}
			>
				<span className="flex min-w-0 flex-col">
					<span>{name}</span>
					<span
						className={cn(
							"truncate font-normal",
							draft.categoryId
								? "text-muted-foreground"
								: "font-medium text-primary",
						)}
					>
						{draft.categoryName ?? "Pick a category"}
						{draft.alreadyAdded && (
							<span className="text-warning"> · Already added</span>
						)}
					</span>
				</span>
				<Money value={draft.amount ?? 0} />
			</Button>
			<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
			<TransactionCategorySheet
				open={review.pickingIndex === index}
				onOpenChange={(open) => {
					if (!open) review.closePicker();
				}}
				value={draft.categoryId ?? undefined}
				onChange={(id) => review.setCategory(index, id)}
			/>
		</div>
	);
}
