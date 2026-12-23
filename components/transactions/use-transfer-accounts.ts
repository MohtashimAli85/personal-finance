import { useStore } from "@/context/store-context";
import type { TransactionDraft } from "./use-transaction-draft";

type DraftPatch = Partial<TransactionDraft>;

/** From/To account logic for a transfer in the add sheet. `account_id` is the
 * From account; `transfer_to_account_id` is the To account, and null means the
 * draft is not a transfer. Each function returns the draft fields to apply.
 * `crossing` is set when exactly one of the two is in the budget. */
export function useTransferAccounts(tx: TransactionDraft) {
	const accounts = useStore((s) => s.accounts);
	const ids = accounts.map((account) => account.id);
	const otherThan = (id: string) => ids.find((other) => other !== id) ?? "";
	const to = tx.transfer_to_account_id ?? "";
	const typeOf = (id: string) =>
		accounts.find((account) => account.id === id)?.account_type;
	const crosses = (first: string, second: string) =>
		!!typeOf(first) && !!typeOf(second) && typeOf(first) !== typeOf(second);
	const between = (from: string, target: string): DraftPatch => ({
		account_id: from,
		transfer_to_account_id: target,
		...(crosses(from, target) ? {} : { category_id: null }),
	});

	return {
		enabled: ids.length > 1,
		fromValue: tx.account_id || undefined,
		toValue: to || undefined,
		crossing: crosses(tx.account_id, to)
			? { leavesBudget: typeOf(tx.account_id) === "on_budget" }
			: null,
		start: (): DraftPatch => {
			const from = tx.account_id || (ids[0] ?? "");
			return { ...between(from, otherThan(from)), category_id: null };
		},
		pickFrom: (id: string) => between(id, to === id ? otherThan(id) : to),
		pickTo: (id: string) => between(tx.account_id, id),
	};
}
