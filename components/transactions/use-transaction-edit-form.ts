"use client";

import { useState } from "react";
import { updateTransactionColumn } from "@/app/actions/transaction/mutations";
import { toastOnError } from "@/lib/action-result";
import { fromCents, toCents } from "@/lib/money";
import { useDeleteTransactions } from "./use-delete-transactions";

const decimal = (cents: number | null) => (cents ? fromCents(cents) : "");

export function useTransactionEditForm({
	tx,
	showAccount,
	onClose,
}: {
	tx: TransactionRow;
	showAccount: boolean;
	onClose: () => void;
}) {
	const { isPending, remove } = useDeleteTransactions();
	const [date, setDate] = useState(tx.date);
	const [accountId, setAccountId] = useState(tx.account_id ?? "");
	const [categoryId, setCategoryId] = useState(tx.category_id ?? "");
	const [notes, setNotes] = useState(tx.notes ?? "");
	const [payment, setPayment] = useState(decimal(tx.payment));
	const [deposit, setDeposit] = useState(decimal(tx.deposit));
	const [status, setStatus] = useState<"pending" | "cleared">(tx.status);
	const [saving, setSaving] = useState(false);

	const save = async () => {
		setSaving(true);
		try {
			const updates: Promise<unknown>[] = [];
			if (date !== tx.date)
				updates.push(
					toastOnError(
						updateTransactionColumn({ id: tx.id, column: "date", value: date }),
					),
				);
			if (showAccount && accountId !== (tx.account_id ?? ""))
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "account_id",
							value: accountId || null,
						}),
					),
				);
			if (categoryId !== (tx.category_id ?? ""))
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "category_id",
							value: categoryId || null,
						}),
					),
				);
			if (notes !== (tx.notes ?? ""))
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "notes",
							value: notes || null,
						}),
					),
				);
			const paymentCents = toCents(payment || 0);
			const txPaymentCents = tx.payment ?? 0;
			if (paymentCents !== txPaymentCents)
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "payment",
							value: payment || "0",
						}),
					),
				);
			const depositCents = toCents(deposit || 0);
			const txDepositCents = tx.deposit ?? 0;
			if (depositCents !== txDepositCents)
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "deposit",
							value: deposit || "0",
						}),
					),
				);
			if (status !== tx.status)
				updates.push(
					toastOnError(
						updateTransactionColumn({
							id: tx.id,
							column: "status",
							value: status,
						}),
					),
				);
			await Promise.all(updates);
			onClose();
		} finally {
			setSaving(false);
		}
	};

	return {
		isPending,
		remove: () => remove([tx.id], onClose),
		date,
		setDate,
		accountId,
		setAccountId,
		categoryId,
		setCategoryId,
		notes,
		setNotes,
		payment,
		setPayment: (value: string) => {
			setPayment(value);
			if (value) setDeposit("");
		},
		deposit,
		setDeposit: (value: string) => {
			setDeposit(value);
			if (value) setPayment("");
		},
		status,
		setStatus,
		saving,
		save,
	};
}
