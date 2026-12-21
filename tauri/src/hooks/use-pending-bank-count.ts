import { useEffect, useState } from "react";
import { loadBankTransactionsPage } from "@/lib/views/bank-transactions";

export function usePendingBankCount(route: string | null) {
	const [count, setCount] = useState(0);
	useEffect(() => {
		if (!route) return;
		let active = true;
		void loadBankTransactionsPage()
			.then((data) => {
				if (active)
					setCount(
						data.transactions.filter((t) => t.status === "pending").length,
					);
			})
			.catch(() => {});
		return () => {
			active = false;
		};
	}, [route]);
	return count;
}
