import { useState } from "react";
import { useStore } from "@/context/store-context";
import { fromCents, toCents } from "@/lib/money";

export interface BalanceRow {
	id: string;
	name: string;
	offBudget: boolean;
	appBalance: number;
	actual: string;
	difference: number;
}

export function useBalanceRows() {
	const accounts = useStore((state) => state.accounts);
	const [actuals, setActuals] = useState<Record<string, string>>({});

	const rows: BalanceRow[] = (accounts ?? []).map((account) => {
		const actual = actuals[account.id] ?? String(fromCents(account.balance));
		return {
			id: account.id,
			name: account.name,
			offBudget: account.account_type === "off_budget",
			appBalance: account.balance,
			actual,
			difference: toCents(actual) - account.balance,
		};
	});
	const appTotal = rows.reduce((sum, row) => sum + row.appBalance, 0);
	const difference = rows.reduce((sum, row) => sum + row.difference, 0);

	const setActual = (accountId: string, actual: string) =>
		setActuals((current) => ({ ...current, [accountId]: actual }));
	const reset = () => setActuals({});

	return { rows, appTotal, difference, setActual, reset };
}
