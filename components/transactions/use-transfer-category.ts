import type { TransferCategory } from "./transfer-category-field";
import { useTransactionEdit } from "./use-transaction-edit";

/** The category of a saved transfer that crosses the budget, whichever of its
 * two legs was opened; null for any other transfer. */
export function useTransferCategory(
	tx: TransactionRow,
): TransferCategory | null {
	const edit = useTransactionEdit(tx.id);
	const { account_type, counterpart_account_type } = tx;
	if (
		!account_type ||
		!counterpart_account_type ||
		account_type === counterpart_account_type
	) {
		return null;
	}
	const budgetLeg = account_type === "on_budget";
	return {
		leavesBudget: budgetLeg ? !!tx.payment : !!tx.deposit,
		value:
			(budgetLeg ? tx.category_id : tx.counterpart_category_id) ?? undefined,
		onChange: (id) => edit("category_id", id),
	};
}
