import type { Metadata } from "next";
import { listUnparsedBankEmailsAction } from "@/app/actions/bank/sender-config";
import {
	BANK_HISTORY_LIMIT,
	getBankTransactions,
} from "@/lib/bank-transaction";
import { getBankSenderConfigs } from "@/lib/mail/bank-sender-config";
import { getMailStatus } from "@/lib/mail/credentials";
import BankTransactionsClient from "./bank-transactions-client";

export const metadata: Metadata = {
	title: "Bank transactions",
	description: "Import transactions from your bank email alerts",
};

export default async function BankTransactionsPage() {
	const [mailStatus, transactions, senderConfigs, unparsed] = await Promise.all(
		[
			getMailStatus(),
			getBankTransactions(),
			getBankSenderConfigs(),
			listUnparsedBankEmailsAction(),
		],
	);

	return (
		<BankTransactionsClient
			transactions={transactions}
			historyLimited={transactions.length >= BANK_HISTORY_LIMIT}
			configured={mailStatus.configured}
			email={mailStatus.email}
			senderConfigs={senderConfigs}
			unparsed={unparsed}
		/>
	);
}
