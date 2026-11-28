"use client";

import { toast } from "sonner";
import {
	bulkCategorizeTransactions,
	bulkUpdateTransactionsStatus,
} from "@/app/actions/transaction/mutations";
import { useTransactionSelection } from "@/context/transaction-selection-context";
import { useServerAction } from "@/hooks/use-server-action";
import { plural } from "@/lib/helper";

export function useBulkClear() {
	const { selectedIds, clearSelection } = useTransactionSelection();
	const { isPending, run } = useServerAction();
	return {
		isPending,
		run: () =>
			run(
				() =>
					bulkUpdateTransactionsStatus({
						ids: Array.from(selectedIds),
						status: "cleared",
					}),
				() => {
					toast.success(`Cleared ${plural(selectedIds.size, "transaction")}`);
					clearSelection();
				},
			),
	};
}

export function useBulkCategorize() {
	const { selectedIds, clearSelection } = useTransactionSelection();
	const { isPending, run } = useServerAction();
	return {
		isPending,
		run: (categoryId: string) =>
			run(
				() =>
					bulkCategorizeTransactions({
						ids: Array.from(selectedIds),
						categoryId,
					}),
				() => {
					toast.success(
						`Categorized ${plural(selectedIds.size, "transaction")}`,
					);
					clearSelection();
				},
			),
	};
}
