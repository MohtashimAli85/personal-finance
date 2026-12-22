import { listUnparsedBankEmailsAction } from "@/app/actions/bank/sender-config";
import {
	BANK_HISTORY_LIMIT,
	type BankTransactionRow,
	countPendingBankTransactions,
	getBankTransactions,
} from "@/lib/bank-transaction";
import {
	type BankSenderConfig,
	getBankSenderConfigs,
} from "@/lib/mail/bank-sender-config";
import { getMailStatus } from "@/lib/mail/credentials";
import { getBankSyncAt } from "@/lib/mail/sync-state";

export type BankTransactionsPageData = {
	transactions: BankTransactionRow[];
	historyLimited: boolean;
	configured: boolean;
	email: string | null;
	senderConfigs: BankSenderConfig[];
	unparsed: Awaited<ReturnType<typeof listUnparsedBankEmailsAction>>;
	lastSyncAt: number | null;
	pendingBankCount: number;
};

export async function loadBankTransactionsPage(): Promise<BankTransactionsPageData> {
	const [
		mailStatus,
		transactions,
		senderConfigs,
		unparsed,
		lastSyncAt,
		pendingBankCount,
	] = await Promise.all([
		getMailStatus(),
		getBankTransactions(),
		getBankSenderConfigs(),
		listUnparsedBankEmailsAction(),
		getBankSyncAt(),
		countPendingBankTransactions(),
	]);

	return {
		transactions,
		historyLimited: transactions.length >= BANK_HISTORY_LIMIT,
		configured: mailStatus.configured,
		email: mailStatus.email,
		senderConfigs,
		unparsed,
		lastSyncAt,
		pendingBankCount,
	};
}
