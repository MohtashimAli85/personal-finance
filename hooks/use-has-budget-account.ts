import { useStore } from "@/context/store-context";

export const useHasBudgetAccount = () =>
	useStore((state) =>
		state.accounts.some((account) => account.account_type === "on_budget"),
	);
