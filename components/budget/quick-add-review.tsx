"use client";

import { X } from "lucide-react";
import AccountCombobox from "@/components/accounts/account-combobox";
import CategoryCombobox from "@/components/categories/category-combobox";
import TransactionCategorySheet from "@/components/transactions/transaction-category-sheet";
import { Button } from "@/components/ui/button";
import { InputNumber } from "@/components/ui/input-number";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
import { dayLabel } from "@/lib/date";
import { fromCents } from "@/lib/money";
import type { QuickAddReviewState, ReviewDraft } from "./use-quick-add-review";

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
	const count = review.saveable.length;
	const picked =
		review.pickingIndex === null
			? undefined
			: review.drafts[review.pickingIndex];

	return (
		<div className="flex flex-col gap-2 rounded-md bg-muted/50 p-2.5 text-sm">
			<ul className="flex max-h-[30vh] flex-col gap-1.5 overflow-y-auto">
				{review.drafts.map((draft, index) => (
					<DraftRow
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
			<Button type="button" onClick={onSave} disabled={saving || count === 0}>
				{saving && <Spinner />}
				{review.saveLabel}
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

function DraftRow({
	draft,
	isMobile,
	saving,
	onRemove,
	onPick,
	onCategory,
	onAccount,
	onAmount,
}: {
	draft: ReviewDraft;
	isMobile: boolean;
	saving: boolean;
	onRemove: () => void;
	onPick: () => void;
	onCategory: (categoryId: string) => void;
	onAccount: (accountId: string) => void;
	onAmount: (value: string) => void;
}) {
	return (
		<li className="flex flex-col gap-1.5 rounded-md border bg-background px-2.5 py-2">
			<div className="flex items-center justify-between gap-2">
				<span className="min-w-0 truncate">{draft.notes ?? draft.text}</span>
				<InputNumber
					aria-label="Amount"
					placeholder="Amount"
					className="w-28 shrink-0"
					value={draft.amount === null ? "" : String(fromCents(draft.amount))}
					onChange={onAmount}
					onKeyDown={(event) => {
						if (event.key === "Enter") event.preventDefault();
					}}
				/>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label={`Remove ${draft.notes ?? draft.text}`}
					className="shrink-0 max-md:size-11"
					disabled={saving}
					onClick={onRemove}
				>
					<X />
				</Button>
			</div>
			<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
				<span>{dayLabel(draft.date)}</span>
				{draft.income && <span>Money in</span>}
				{draft.alreadyAdded && (
					<span className="text-warning">Already added</span>
				)}
				<AccountCombobox
					value={draft.accountId ?? undefined}
					label={draft.accountName ?? undefined}
					onChange={onAccount}
					variant="default"
				/>
				{isMobile ? (
					<Button type="button" variant="outline" size="xs" onClick={onPick}>
						{draft.categoryName ?? "Pick category"}
					</Button>
				) : (
					<CategoryCombobox
						value={draft.categoryId ?? undefined}
						label={draft.categoryName ?? undefined}
						onChange={onCategory}
						variant="default"
					/>
				)}
			</div>
		</li>
	);
}
