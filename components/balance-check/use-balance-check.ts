import { useState, useTransition } from "react";
import { saveBalanceCheck } from "@/app/actions/balance-check/mutations";
import { actionError } from "@/lib/action-result";
import { fromCents } from "@/lib/money";
import { useBalanceRows } from "./use-balance-rows";

export function useBalanceCheck(pendingTotal: number) {
	const balances = useBalanceRows();
	const [open, setOpen] = useState(false);
	const [categories, setCategories] = useState<Record<string, string>>({});
	const [error, setError] = useState<string>();
	const [isSaving, startTransition] = useTransition();

	const changed = balances.rows.filter((row) => row.difference !== 0);
	const differenceWithPending = balances.difference - pendingTotal;
	const canSave = changed.every((row) => row.offBudget || categories[row.id]);

	const reset = () => {
		balances.reset();
		setCategories({});
		setError(undefined);
	};

	const changeOpen = (next: boolean) => {
		setOpen(next);
		if (!next) reset();
	};

	const setCategory = (accountId: string, categoryId: string) =>
		setCategories((current) => ({ ...current, [accountId]: categoryId }));

	const save = () => {
		const adjustments = changed.map((row) => ({
			accountId: row.id,
			categoryId: row.offBudget ? null : (categories[row.id] ?? null),
			amount: fromCents(row.difference),
		}));
		startTransition(async () => {
			const result = await saveBalanceCheck({ adjustments });
			if (!result.success) {
				setError(actionError(result));
				return;
			}
			changeOpen(false);
		});
	};

	return {
		...balances,
		open,
		changeOpen,
		changed,
		categories,
		setCategory,
		differenceWithPending,
		canSave,
		isSaving,
		error,
		save,
	};
}
