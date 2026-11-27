import { useCallback, useEffect, useState } from "react";
import { getAccounts } from "@/lib/account";

export type PilotAccount = {
	id: string;
	name: string;
	balance: number;
};

export function usePilotAccounts() {
	const [accounts, setAccounts] = useState<PilotAccount[]>([]);
	const [loading, setLoading] = useState(false);

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			const rows = await getAccounts();
			setAccounts(
				rows.map((row) => ({
					id: row.id,
					name: row.name,
					balance: row.balance,
				})),
			);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		// eslint-disable-next-line react/set-state-in-effect
		void refresh();
	}, [refresh]);

	return { accounts, loading, refresh };
}
