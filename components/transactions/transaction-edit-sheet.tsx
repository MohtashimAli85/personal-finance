"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import TransactionSheetFields from "./transaction-sheet-fields";
import { useTransactionEditForm } from "./use-transaction-edit-form";

function EditForm({
	tx,
	showAccount,
	onClose,
}: {
	tx: TransactionRow;
	showAccount: boolean;
	onClose: () => void;
}) {
	const form = useTransactionEditForm({ tx, showAccount, onClose });

	return (
		<ResponsiveSheet
			open
			onOpenChange={(next) => !next && onClose()}
			title="Edit transaction"
			description="Update the transaction details and save your changes."
			desktopSide="bottom"
			contentClassName="md:max-h-[90svh] md:rounded-t-xl"
			bodyClassName="px-0"
			footer={
				<div className="flex w-full items-center justify-between gap-2">
					<Button
						variant="destructive"
						className="h-11 min-h-11"
						disabled={form.isPending || form.saving}
						onClick={form.remove}
					>
						<Trash2 />
						Delete
					</Button>
					<Button
						className="h-11 min-h-11"
						disabled={form.saving}
						onClick={form.save}
					>
						Save
					</Button>
				</div>
			}
		>
			<TransactionSheetFields
				date={form.date}
				onDateChange={form.setDate}
				account={
					showAccount
						? {
								value: form.accountId || undefined,
								label: tx.account_name ?? undefined,
								onChange: form.setAccountId,
							}
						: undefined
				}
				category={{
					accountId: form.accountId || tx.account_id,
					value: form.categoryId || undefined,
					label: tx.category_name ?? undefined,
					onChange: form.setCategoryId,
				}}
				notes={{
					value: form.notes,
					onChange: (e) => form.setNotes(e.target.value),
				}}
				payment={{
					value: form.payment || undefined,
					onChange: (value) => form.setPayment(value ? String(value) : ""),
				}}
				deposit={{
					value: form.deposit || undefined,
					onChange: (value) => form.setDeposit(value ? String(value) : ""),
				}}
				status={{ value: form.status, onChange: form.setStatus }}
			/>
		</ResponsiveSheet>
	);
}

export default function TransactionEditSheet({
	tx,
	showAccount,
	onClose,
}: {
	tx: TransactionRow | null;
	showAccount: boolean;
	onClose: () => void;
}) {
	const open = !!tx;
	useBackClose(open, onClose);

	if (!tx) return null;
	return <EditForm tx={tx} showAccount={showAccount} onClose={onClose} />;
}
