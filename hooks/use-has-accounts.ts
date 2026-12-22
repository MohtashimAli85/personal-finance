import { useStore } from "@/context/store-context";

export const useHasAccounts = () =>
	useStore((state) => state.accounts.length > 0);
