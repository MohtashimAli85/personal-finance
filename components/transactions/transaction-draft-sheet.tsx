"use client";

import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useTransactionContext } from "@/context/transaction-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import TransactionSheetFields from "./transaction-sheet-fields";
import { useDraftSheetFields } from "./use-draft-sheet-fields";
import { useSheetPopups } from "./use-sheet-popups";
import type { TransactionDraft } from "./use-transaction-draft";

function DraftSheetContent({
	tx,
	showAccount,
}: {
	tx: TransactionDraft;
	showAccount: boolean;
}) {
	const { addTransaction, cancelTransaction } = useTransactionContext();
	const fields = useDraftSheetFields(tx, showAccount);
	const popups = useSheetPopups();

	return (
		<ResponsiveSheet
			open
			onOpenChange={(next) => !next && cancelTransaction()}
			title="Add transaction"
			desktopSide="bottom"
			contentClassName="md:max-h-[90svh] md:rounded-t-xl"
			bodyClassName="px-4"
			onSubmit={(event) => {
				event.preventDefault();
				addTransaction(false);
			}}
			footer={
				<Button type="submit" className="h-12 min-h-12 w-full">
					Save
				</Button>
			}
		>
			<TransactionSheetFields fields={fields} popups={popups} />
		</ResponsiveSheet>
	);
}

export default function TransactionDraftSheet({
	showAccount,
}: {
	showAccount: boolean;
}) {
	const isMobile = useIsMobile();
	const { transaction: tx, cancelTransaction } = useTransactionContext();
	const open = isMobile && !!tx;
	useBackClose(open, cancelTransaction);

	if (!open || !tx) return null;
	return <DraftSheetContent tx={tx} showAccount={showAccount} />;
}
