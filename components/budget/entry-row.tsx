"use client";

import type { ReactNode } from "react";
import AccountCombobox from "@/components/accounts/account-combobox";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/date";
import DraftAmountInput from "./draft-amount-input";
import DraftRemoveButton from "./draft-remove-button";
import { draftName } from "./quick-add-review-logic";
import type { ReviewDraft } from "./use-quick-add-review";

export default function EntryRow({
	draft,
	severalAccounts,
	saving,
	onRemove,
	onPick,
	onAccount,
	onAmount,
	children,
}: {
	draft: ReviewDraft;
	severalAccounts: boolean;
	saving: boolean;
	onRemove: () => void;
	onPick: () => void;
	onAccount: (accountId: string) => void;
	onAmount: (value: string) => void;
	children?: ReactNode;
}) {
	const name = draftName(draft);

	return (
		<li className="flex flex-col gap-3 rounded-xl border p-3">
			<div className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<p className="line-clamp-2 text-base font-semibold break-words">
						{name}
					</p>
					<p className="text-sm text-muted-foreground">
						{dayLabel(draft.date)}
						{draft.income && (
							<span className="font-medium text-positive"> · Money in</span>
						)}
						{draft.alreadyAdded && (
							<span className="text-warning"> · Already added</span>
						)}
					</p>
				</div>
				<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
			</div>
			<div className="grid grid-cols-2 gap-3">
				<DraftAmountInput
					className="h-12 text-lg font-semibold tabular-nums"
					amount={draft.amount}
					onChange={onAmount}
				/>
				<Button
					type="button"
					variant={draft.categoryId ? "outline" : "default"}
					className="h-12 min-w-0"
					disabled={saving}
					onClick={onPick}
				>
					<span className="truncate">
						{draft.categoryName ?? "Pick category"}
					</span>
				</Button>
			</div>
			{severalAccounts && (
				<AccountCombobox
					aria-label="Account"
					value={draft.accountId ?? undefined}
					label={draft.accountName ?? undefined}
					onChange={onAccount}
					className="h-11 w-full"
					showTrigger
				/>
			)}
			{children}
		</li>
	);
}
