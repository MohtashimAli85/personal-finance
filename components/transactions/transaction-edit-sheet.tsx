"use client";

import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import TransactionSheetFields from "./transaction-sheet-fields";
import TransactionTransferSheet from "./transaction-transfer-sheet";
import { useSheetPopups } from "./use-sheet-popups";
import { useTransactionEditForm } from "./use-transaction-edit-form";

function EditForm({
	tx,
	onClose,
}: {
	tx: TransactionRow;
	onClose: () => void;
}) {
	const { fields, save, saving } = useTransactionEditForm({ tx, onClose });
	const popups = useSheetPopups();

	return (
		<ResponsiveSheet
			open
			onOpenChange={(next) => !next && onClose()}
			title="Edit transaction"
			desktopSide="bottom"
			contentClassName="md:max-h-[90svh] md:rounded-t-xl"
			bodyClassName="px-4"
			footer={
				<Button
					className="h-12 min-h-12 w-full"
					disabled={saving}
					onClick={save}
				>
					Save
				</Button>
			}
		>
			<TransactionSheetFields fields={fields} popups={popups} />
		</ResponsiveSheet>
	);
}

export default function TransactionEditSheet({
	tx,
	onClose,
}: {
	tx: TransactionRow | null;
	onClose: () => void;
}) {
	const open = !!tx;
	useBackClose(open, onClose);

	if (!tx) return null;
	if (tx.transfer_id)
		return <TransactionTransferSheet tx={tx} onClose={onClose} />;
	return <EditForm tx={tx} onClose={onClose} />;
}
