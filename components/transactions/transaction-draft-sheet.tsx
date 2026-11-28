"use client";

import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useTransactionContext } from "@/context/transaction-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import TransactionSheetFields from "./transaction-sheet-fields";

function DraftSheetContent({ showAccount }: { showAccount: boolean }) {
	const {
		transaction: tx,
		updateTransaction,
		addTransaction,
		cancelTransaction,
	} = useTransactionContext();

	if (!tx) return null;

	return (
		<ResponsiveSheet
			open
			onOpenChange={(next) => !next && cancelTransaction()}
			title="Add transaction"
			description="Enter an amount in either Payment or Deposit."
			desktopSide="bottom"
			contentClassName="md:max-h-[90svh] md:rounded-t-xl"
			bodyClassName="px-4"
			onSubmit={(event) => {
				event.preventDefault();
				addTransaction(false);
			}}
			footer={
				<div className="flex w-full justify-end gap-2">
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11"
						onClick={cancelTransaction}
					>
						Cancel
					</Button>
					<Button type="submit" className="h-11 min-h-11">
						Add transaction
					</Button>
				</div>
			}
		>
			<TransactionSheetFields
				date={tx.date}
				onDateChange={(date) => updateTransaction({ date })}
				account={
					showAccount
						? {
								value: tx.account_id || undefined,
								onChange: (value) => updateTransaction({ account_id: value }),
							}
						: undefined
				}
				category={{
					accountId: tx.account_id,
					value: tx.category_id ?? undefined,
					onChange: (value) => updateTransaction({ category_id: value }),
				}}
				notes={{
					value: tx.notes,
					onChange: (e) => updateTransaction({ notes: e.target.value }),
				}}
				payment={{
					value: tx.payment || undefined,
					onChange: (value) =>
						updateTransaction({ payment: Number(value), deposit: 0 }),
				}}
				deposit={{
					value: tx.deposit || undefined,
					onChange: (value) =>
						updateTransaction({ payment: 0, deposit: Number(value) }),
				}}
			/>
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

	if (!open) return null;
	return <DraftSheetContent showAccount={showAccount} />;
}
