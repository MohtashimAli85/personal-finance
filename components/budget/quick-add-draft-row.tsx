"use client";

import AccountCombobox from "@/components/accounts/account-combobox";
import CategoryCombobox from "@/components/categories/category-combobox";
import { dayLabel } from "@/lib/date";
import DraftAmountInput from "./draft-amount-input";
import DraftRemoveButton from "./draft-remove-button";
import type { ReviewDraft } from "./use-quick-add-review";

export default function QuickAddDraftRow({
	draft,
	saving,
	onRemove,
	onCategory,
	onAccount,
	onAmount,
}: {
	draft: ReviewDraft;
	saving: boolean;
	onRemove: () => void;
	onCategory: (categoryId: string) => void;
	onAccount: (accountId: string) => void;
	onAmount: (value: string) => void;
}) {
	const name = draft.notes ?? draft.text;

	return (
		<li className="flex flex-col gap-1.5 rounded-md border bg-background px-2.5 py-2">
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0 flex-1">
					<span className="block truncate">{name}</span>
				</div>
				<DraftAmountInput
					className="w-28 shrink-0"
					amount={draft.amount}
					onChange={onAmount}
				/>
				<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
			</div>
			<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
				<span>{dayLabel(draft.date)}</span>
				<AccountCombobox
					aria-label="Account"
					value={draft.accountId ?? undefined}
					label={draft.accountName ?? undefined}
					onChange={onAccount}
					variant="default"
					showTrigger={false}
				/>
				<CategoryCombobox
					value={draft.categoryId ?? undefined}
					label={draft.categoryName ?? undefined}
					onChange={onCategory}
					variant="default"
				/>
			</div>
		</li>
	);
}
