"use client";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import TransactionEditForm from "./transaction-edit-form";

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
	return (
		<Sheet open={open} onOpenChange={(next) => !next && onClose()}>
			<SheetContent
				side="bottom"
				className="max-h-[90svh] overflow-y-auto rounded-t-xl"
			>
				{tx && (
					<TransactionEditForm
						tx={tx}
						showAccount={showAccount}
						onClose={onClose}
					/>
				)}
			</SheetContent>
		</Sheet>
	);
}
