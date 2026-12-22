"use client";

import { useState } from "react";
import { useStore } from "@/context/store-context";
import { fromCents, toCents } from "@/lib/money";
import type { SheetFields } from "./transaction-sheet-fields";
import { isAmountMissing, useAmountRequired } from "./use-amount-required";
import { useDeleteTransactions } from "./use-delete-transactions";
import { useIsOffBudget } from "./use-is-off-budget";
import { useTransactionDirection } from "./use-transaction-direction";
import { useTransactionEdit } from "./use-transaction-edit";

const decimal = (cents: number | null) =>
	cents ? String(fromCents(cents)) : "";

export function useTransactionEditForm({
	tx,
	onClose,
}: {
	tx: TransactionRow;
	onClose: () => void;
}) {
	const edit = useTransactionEdit(tx.id);
	const accounts = useStore((s) => s.accounts);
	const { isPending, remove } = useDeleteTransactions();
	const [date, setDate] = useState(tx.date);
	const [accountId, setAccountId] = useState(tx.account_id ?? "");
	const [categoryId, setCategoryId] = useState(tx.category_id ?? "");
	const [notes, setNotes] = useState(tx.notes ?? "");
	const [amount, setAmount] = useState(decimal(tx.deposit || tx.payment));
	const [status, setStatus] = useState<"pending" | "cleared">(tx.status);
	const [saving, setSaving] = useState(false);
	const { amountError, amountInputRef, rejectMissingAmount, clearAmountError } =
		useAmountRequired();
	const initialDirection = tx.deposit ? "received" : "spent";
	const { direction, choose } = useTransactionDirection({
		initial: initialDirection,
		categoryId: categoryId || null,
		onCategoryChange: (id) => setCategoryId(id ?? ""),
	});
	const offBudget = useIsOffBudget(accountId || tx.account_id);

	const save = async () => {
		if (isAmountMissing(toCents(amount))) {
			rejectMissingAmount();
			return;
		}
		setSaving(true);
		try {
			const updates: Promise<unknown>[] = [];
			if (date !== tx.date) updates.push(edit("date", date));
			if (accountId !== (tx.account_id ?? ""))
				updates.push(edit("account_id", accountId || null));
			if (categoryId !== (tx.category_id ?? ""))
				updates.push(edit("category_id", categoryId || null));
			if (notes !== (tx.notes ?? ""))
				updates.push(edit("notes", notes || null));
			const oldCents =
				(initialDirection === "received" ? tx.deposit : tx.payment) ?? 0;
			const amountChanged =
				direction !== initialDirection || toCents(amount) !== oldCents;
			if (amountChanged && direction === "received")
				updates.push(edit("deposit", amount));
			if (amountChanged && direction === "spent")
				updates.push(edit("payment", amount));
			if (status !== tx.status) updates.push(edit("status", status));
			await Promise.all(updates);
			onClose();
		} finally {
			setSaving(false);
		}
	};

	const fields: SheetFields = {
		direction,
		onDirectionChange: choose,
		amount,
		amountError,
		amountInputRef,
		onAmountChange: (value) => {
			clearAmountError();
			setAmount(value);
		},
		categoryId: categoryId || undefined,
		onCategoryChange: (id) => setCategoryId(id ?? ""),
		offBudget,
		date,
		onDateChange: setDate,
		moreAccount:
			accounts.length > 1
				? { value: accountId || undefined, onChange: setAccountId }
				: undefined,
		notes,
		onNotesChange: setNotes,
		status: {
			cleared: status === "cleared",
			onChange: (cleared) => setStatus(cleared ? "cleared" : "pending"),
		},
		onDelete: () => remove([tx.id], onClose),
		deleting: isPending || saving,
	};

	return { fields, save, saving };
}
