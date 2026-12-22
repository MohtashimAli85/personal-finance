import {
	getAccountById,
	getAccounts,
	getDefaultAccountId,
} from "@/lib/account";
import { countPendingBankTransactions } from "@/lib/bank-transaction";
import { toDateKey } from "@/lib/date";
import { getTransactions, getTransactionTotals } from "@/lib/transaction";

export type TransactionDraftData = {
	accountId?: string;
	initialCategoryId?: string;
	initialAccountId?: string;
	initialDate?: string;
	autoInitialize?: boolean;
};

export type TransactionRegisterData = {
	title: string;
	description?: string;
	balance: number;
	accountId?: string;
	searchParams: SearchParams;
	draft: TransactionDraftData;
	transactions: TransactionRow[];
	hasMore: boolean;
	totals: {
		count: number;
		pending: number;
		payment: number;
		deposit: number;
	};
	pendingBankCount?: number;
};

export async function loadTransactionsPage(
	searchParams: SearchParams,
): Promise<TransactionRegisterData> {
	const today = toDateKey(new Date());
	const { from, to } = searchParams;
	const [accounts, defaultAccountId, txResult, totals, pendingBankCount] =
		await Promise.all([
			getAccounts(),
			getDefaultAccountId(),
			getTransactions(searchParams),
			getTransactionTotals(searchParams),
			countPendingBankTransactions(),
		]);
	const balance = accounts.reduce((sum, account) => sum + account.balance, 0);
	return {
		title: "Transactions",
		description: "All accounts",
		balance,
		searchParams,
		draft: {
			initialCategoryId: searchParams.draftCategoryId || "",
			initialAccountId: searchParams.draftAccountId || defaultAccountId || "",
			initialDate:
				from && (from > today || (to && to <= today)) ? from : undefined,
			autoInitialize: Boolean(searchParams.new),
		},
		transactions: txResult.data,
		hasMore: txResult.hasMore,
		totals,
		pendingBankCount,
	};
}

export async function loadAccountTransactionsPage(
	accountId: string,
	searchParams: SearchParams,
): Promise<TransactionRegisterData | null> {
	const account = await getAccountById(accountId);
	if (!account || account.closed_at) return null;
	const filters = { ...searchParams, accountId };
	const [txResult, totals] = await Promise.all([
		getTransactions(filters),
		getTransactionTotals(filters),
	]);
	return {
		title: account.name,
		description:
			account.account_type === "off_budget"
				? "Off-budget account"
				: "Budget account",
		balance: account.balance,
		accountId,
		searchParams,
		draft: {
			accountId,
			autoInitialize: Boolean(searchParams.new),
		},
		transactions: txResult.data,
		hasMore: txResult.hasMore,
		totals,
	};
}
