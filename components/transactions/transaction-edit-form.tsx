"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { updateTransactionColumn } from "@/app/actions/transaction/mutations";
import { Button } from "@/components/ui/button";
import {
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { toastOnError } from "@/lib/action-result";
import { fromCents, toCents } from "@/lib/money";
import TransactionSheetFields from "./transaction-sheet-fields";
import { useDeleteTransactions } from "./use-delete-transactions";

const decimal = (cents: number | null) => (cents ? fromCents(cents) : "");

export default function EditForm({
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

	return (
		<>
			<SheetHeader>
				<SheetTitle>Edit transaction</SheetTitle>
				<SheetDescription>
					Update the transaction details and save your changes.
				</SheetDescription>
			</SheetHeader>
			<div className="px-4">
				<TransactionSheetFields
					date={date}
					onDateChange={setDate}
					account={
						showAccount
							? {
									value: accountId || undefined,
									label: tx.account_name ?? undefined,
									onChange: setAccountId,
								}
							: undefined
					}
					category={{
						accountId: accountId || tx.account_id,
						value: categoryId || undefined,
						label: tx.category_name ?? undefined,
						onChange: setCategoryId,
					}}
					notes={{
						value: notes,
						onChange: (e) => setNotes(e.target.value),
					}}
					payment={{
						value: payment || undefined,
						onChange: (value) => {
							setPayment(value ? String(value) : "");
							if (value) setDeposit("");
						},
					}}
					deposit={{
						value: deposit || undefined,
						onChange: (value) => {
							setDeposit(value ? String(value) : "");
							if (value) setPayment("");
						},
					}}
					status={{ value: status, onChange: setStatus }}
				/>
			</div>
			<SheetFooter className="flex-row justify-between border-t pt-4">
				<Button
					variant="destructive"
					className="h-11 min-h-11"
					disabled={isPending || saving}
					onClick={() => remove([tx.id], onClose)}
				>
					<Trash2 />
					Delete
				</Button>
				<Button className="h-11 min-h-11" disabled={saving} onClick={save}>
					Save
				</Button>
			</SheetFooter>
		</>
	);
}
