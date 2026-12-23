"use client";

import AccountCombobox from "@/components/accounts/account-combobox";
import CategoryCombobox from "@/components/categories/category-combobox";
import { SHEET_SELECT } from "@/components/transactions/transaction-cells";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/date";
import { cn } from "@/lib/tailwindcss/utils";
import DraftAmountInput from "./draft-amount-input";
import DraftRemoveButton from "./draft-remove-button";
import type { ReviewDraft } from "./use-quick-add-review";

export default function QuickAddDraftRow({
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
	const name = draft.notes ?? draft.text;
	const details = (
		<>
			<span>{dayLabel(draft.date)}</span>
			{draft.income && <span>Money in</span>}
			{draft.alreadyAdded && (
				<span className="text-warning">Already added</span>
			)}
		</>
	);

	return (
		<li className="flex flex-col gap-1.5 rounded-md border bg-background px-2.5 py-2">
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0 flex-1">
					<span className="block truncate">{name}</span>
					{isMobile && (
						<div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
							{details}
						</div>
					)}
				</div>
				<DraftAmountInput
					className="w-28 shrink-0 max-md:h-11"
					amount={draft.amount}
					onChange={onAmount}
				/>
				<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
			</div>
			<div
				className={cn(
					isMobile
						? "grid grid-cols-2 gap-2"
						: "flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground",
				)}
			>
				{!isMobile && details}
				<AccountCombobox
					aria-label="Account"
					value={draft.accountId ?? undefined}
					label={draft.accountName ?? undefined}
					onChange={onAccount}
					variant="default"
					className={isMobile ? cn(SHEET_SELECT, "w-full min-w-0") : undefined}
					showTrigger={isMobile}
				/>
				{isMobile ? (
					<Button
						type="button"
						variant={draft.categoryId ? "outline" : "default"}
						className={cn(SHEET_SELECT, "min-w-0")}
						onClick={onPick}
					>
						<span className="truncate">
							{draft.categoryName ?? "Pick category"}
						</span>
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
