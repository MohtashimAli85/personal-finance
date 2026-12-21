import { type TransitionStartFunction, useState } from "react";
import {
	acceptBankTransactions,
	rejectBankTransactions,
} from "@/app/actions/bank/sync";
import { useStore } from "@/context/store-context";
import { toastOnError } from "@/lib/action-result";
import {
	BANK_CHARGES_CATEGORY,
	BANK_FEE_TITLE,
} from "@/lib/bank-parsers/helpers";
import type { BankTransactionRow } from "@/lib/bank-transaction";

export function usePendingReview(
	transactions: BankTransactionRow[],
	_startTransition: TransitionStartFunction,
) {
	const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
	const [acceptCategory, setAcceptCategory] = useState<Record<string, string>>(
		{},
	);
	const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
	const groups = useStore((s) => s.groupedCategories);
	const bankChargesId = groups
		?.flatMap((group) => group.categories)
		.find((category) => category.name === BANK_CHARGES_CATEGORY)?.id;
	const pendingTransactions = transactions.filter(
		(t) => t.status === "pending" && !removedIds.has(t.id),
	);

	const categoryFor = (t: BankTransactionRow) =>
		acceptCategory[t.id] ??
		t.category_id ??
		(t.notes === BANK_FEE_TITLE ? bankChargesId : undefined);

	const setCategory = (id: string, value: string) =>
		setAcceptCategory((prev) => ({ ...prev, [id]: value }));

	const run = (
		rows: BankTransactionRow[],
		action: () => Promise<ActionState>,
	) => {
		const ids = rows.map((t) => t.id);
		setBusyIds(new Set(ids));
		setRemovedIds((prev) => {
			const next = new Set(prev);
			for (const id of ids) next.add(id);
			return next;
		});
		void (async () => {
			const result = await action();
			await toastOnError(Promise.resolve(result));
			if (!result.success) {
				setRemovedIds((prev) => {
					const next = new Set(prev);
					for (const id of ids) next.delete(id);
					return next;
				});
			}
			setBusyIds(new Set());
		})();
	};

	const accept = (rows: BankTransactionRow[]) =>
		run(rows, () =>
			acceptBankTransactions(
				rows.map((t) => ({ id: t.id, categoryId: categoryFor(t) ?? null })),
			),
		);

	const reject = (rows: BankTransactionRow[]) =>
		run(rows, () => rejectBankTransactions(rows.map((t) => t.id)));

	return {
		pendingTransactions,
		busyIds,
		categoryFor,
		setCategory,
		accept,
		reject,
	};
}
