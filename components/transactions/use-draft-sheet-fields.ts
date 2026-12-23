"use client";

import { useStore } from "@/context/store-context";
import { useTransactionContext } from "@/context/transaction-context";
import type { SheetFields } from "./transaction-sheet-fields";
import { useIsOffBudget } from "./use-is-off-budget";
import {
	type Direction,
	useTransactionDirection,
} from "./use-transaction-direction";
import type { TransactionDraft } from "./use-transaction-draft";
import { useTransferAccounts } from "./use-transfer-accounts";

const splitAmount = (direction: Direction, value: number) =>
	direction === "received"
		? { payment: 0, deposit: value }
		: { payment: value, deposit: 0 };

export function useDraftSheetFields(
	tx: TransactionDraft,
	showAccount: boolean,
): SheetFields {
	const { updateTransaction, amountError, amountInputRef, clearAmountError } =
		useTransactionContext();
	const accounts = useStore((s) => s.accounts);
	const offBudget = useIsOffBudget(tx.account_id);
	const value = tx.payment || tx.deposit;
	const spendOrReceive = useTransactionDirection({
		initial: tx.deposit ? "received" : "spent",
		categoryId: tx.category_id,
		onCategoryChange: (category_id) => updateTransaction({ category_id }),
	});
	const transfers = useTransferAccounts(tx);
	const direction: Direction =
		tx.transfer_to_account_id === null ? spendOrReceive.direction : "transfer";

	const onDirectionChange = (next: Direction) => {
		if (next === direction) return;
		if (next === "transfer") {
			updateTransaction({
				...transfers.start(),
				...splitAmount(next, value),
			});
			return;
		}
		spendOrReceive.choose(next);
		updateTransaction({
			transfer_to_account_id: null,
			...(direction === "transfer" ? { category_id: null } : {}),
			...splitAmount(next, value),
		});
	};

	return {
		direction,
		onDirectionChange,
		amount: value ? String(value) : "",
		amountError,
		amountInputRef,
		onAmountChange: (amount) => {
			clearAmountError();
			updateTransaction(splitAmount(direction, Number(amount)));
		},
		autoFocusAmount: true,
		categoryId: tx.category_id ?? undefined,
		onCategoryChange: (category_id) => updateTransaction({ category_id }),
		offBudget,
		date: tx.date,
		onDateChange: (date) => updateTransaction({ date }),
		account:
			showAccount && accounts.length > 1
				? {
						value: tx.account_id || undefined,
						onChange: (account_id) => updateTransaction({ account_id }),
					}
				: undefined,
		transfer: transfers.enabled
			? {
					from: {
						value: transfers.fromValue,
						onChange: (id) => updateTransaction(transfers.pickFrom(id)),
					},
					to: {
						value: transfers.toValue,
						onChange: (id) => updateTransaction(transfers.pickTo(id)),
					},
				}
			: undefined,
		transferCategory: transfers.crossing
			? {
					...transfers.crossing,
					value: tx.category_id ?? undefined,
					onChange: (category_id) => updateTransaction({ category_id }),
				}
			: undefined,
		notes: tx.notes,
		onNotesChange: (notes) => updateTransaction({ notes }),
	};
}
