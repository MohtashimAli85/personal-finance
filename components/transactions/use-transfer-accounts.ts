import { useStore } from "@/context/store-context";
import type { TransactionDraft } from "./use-transaction-draft";

type DraftPatch = Partial<TransactionDraft>;

/** From/To account logic for a transfer in the add sheet. `account_id` is the
 * From account; `transfer_to_account_id` is the To account, and null means the
 * draft is not a transfer. Each function returns the draft fields to apply. */
export function useTransferAccounts(tx: TransactionDraft) {
	const accounts = useStore((s) => s.accounts);
	const ids = accounts.map((account) => account.id);
	const otherThan = (id: string) => ids.find((other) => other !== id) ?? "";
	const to = tx.transfer_to_account_id ?? "";

	return {
		enabled: ids.length > 1,
		fromValue: tx.account_id || undefined,
		toValue: to || undefined,
		start: (): DraftPatch => {
			const from = tx.account_id || (ids[0] ?? "");
			return { account_id: from, transfer_to_account_id: otherThan(from) };
		},
		pickFrom: (id: string): DraftPatch => ({
			account_id: id,
			transfer_to_account_id: to === id ? otherThan(id) : to,
		}),
		pickTo: (id: string): DraftPatch => ({ transfer_to_account_id: id }),
	};
}
