"use client";

import { updateTransactionColumn } from "@/app/actions/transaction/mutations";
import { toastOnError } from "@/lib/action-result";

export function useToggleCleared() {
	return (row: TransactionRow) =>
		void toastOnError(
			updateTransactionColumn({
				id: row.id,
				column: "status",
				value: row.status === "cleared" ? "pending" : "cleared",
			}),
		);
}
