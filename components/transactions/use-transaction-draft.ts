import { useRef, useState } from "react";
import { toast } from "sonner";
import {
	createTransaction,
	createTransfer,
} from "@/app/actions/transaction/mutations";
import { useServerAction } from "@/hooks/use-server-action";
import { toDateKey } from "@/lib/date";
import { isAmountMissing, useAmountRequired } from "./use-amount-required";

/** A transaction being typed in. payment/deposit are decimals as entered,
 * not cents - the server action converts them. */
export interface TransactionDraft {
	payment: number;
	deposit: number;
	date: string;
	notes: string;
	account_id: string;
	transfer_to_account_id: string | null;
	category_id: string | null;
}

const transferError = (from: string, to: string) => {
	if (!from || !to) return "Choose both accounts for this transfer.";
	if (from === to) return "Pick two different accounts.";
	return null;
};

export interface TransactionDraftOptions {
	accountId?: string;
	initialCategoryId?: string;
	initialAccountId?: string;
	initialDate?: string;
	autoInitialize?: boolean;
}

export function useTransactionDraft({
	accountId = "",
	initialCategoryId = "",
	initialAccountId = "",
	initialDate,
	autoInitialize = false,
}: TransactionDraftOptions) {
	const fresh = (): TransactionDraft => ({
		payment: 0,
		deposit: 0,
		notes: "",
		date: initialDate ?? toDateKey(new Date()),
		account_id: accountId || initialAccountId,
		transfer_to_account_id: null,
		category_id: initialCategoryId || null,
	});
	const [transaction, setTransaction] = useState<TransactionDraft | undefined>(
		() => (autoInitialize ? fresh() : undefined),
	);
	const latest = useRef(transaction);
	const { run } = useServerAction();
	const { amountError, amountInputRef, rejectMissingAmount, clearAmountError } =
		useAmountRequired();

	const save = (next: TransactionDraft | undefined) => {
		latest.current = next;
		setTransaction(next);
	};
	const initializeTransaction = () => save(fresh());
	const cancelTransaction = () => save(undefined);
	const updateTransaction = (fields: Partial<TransactionDraft>) => {
		if (latest.current) save({ ...latest.current, ...fields });
	};
	const addTransaction = (keepOpen = true) => {
		const tx = latest.current;
		if (!tx) return;
		const done = keepOpen ? initializeTransaction : cancelTransaction;
		const to = tx.transfer_to_account_id;
		if (to !== null) {
			const error = transferError(tx.account_id, to);
			if (error) {
				toast.error(error);
				return;
			}
			run(
				() =>
					createTransfer({
						fromAccountId: tx.account_id,
						toAccountId: to,
						amount: tx.payment,
						date: tx.date,
						notes: tx.notes,
						categoryId: tx.category_id,
					}),
				done,
			);
			return;
		}
		if (!tx.account_id) {
			toast.error("Choose an account for this transaction.");
			return;
		}
		run(() => createTransaction(tx), done);
	};
	const saveTransaction = () => {
		const tx = latest.current;
		if (!tx) return;
		if (isAmountMissing(tx.payment || tx.deposit)) {
			rejectMissingAmount();
			return;
		}
		addTransaction(false);
	};

	return {
		transaction,
		initializeTransaction,
		cancelTransaction,
		updateTransaction,
		addTransaction,
		saveTransaction,
		amountError,
		amountInputRef,
		clearAmountError,
	};
}
