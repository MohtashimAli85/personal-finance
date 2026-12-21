"use client";

import TransactionEditSheet from "@/components/transactions/transaction-edit-sheet";
import TransactionMobileRow from "@/components/transactions/transaction-mobile-row";
import { useDeleteTransactions } from "@/components/transactions/use-delete-transactions";
import { useEditingTransaction } from "@/components/transactions/use-editing-transaction";
import { useToggleCleared } from "@/components/transactions/use-toggle-cleared";
import { TransactionSelectionProvider } from "@/context/transaction-selection-context";

export default function RecentTransactionsMobile({
	transactions,
}: {
	transactions: TransactionRow[];
}) {
	const edit = useEditingTransaction(transactions);
	const { remove } = useDeleteTransactions();
	const toggleCleared = useToggleCleared();

	if (transactions.length === 0) {
		return (
			<p className="px-6 pb-6 text-sm text-muted-foreground">
				No transactions yet.
			</p>
		);
	}

	return (
		<TransactionSelectionProvider transactions={transactions}>
			<div className="[&>div:last-child]:border-b-0 [&_button]:bg-card [&_button]:px-4">
				{transactions.map((tx) => (
					<TransactionMobileRow
						key={tx.id}
						tx={tx}
						showAccount
						selectionMode={false}
						selectable={false}
						onOpen={edit.open}
						onDelete={(id) => remove([id])}
						onToggleCleared={toggleCleared}
					/>
				))}
			</div>
			<TransactionEditSheet tx={edit.editing} onClose={edit.close} />
		</TransactionSelectionProvider>
	);
}
