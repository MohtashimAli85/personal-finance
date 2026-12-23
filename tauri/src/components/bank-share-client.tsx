import PendingReviewCard from "@/app/bank-transactions/pending-review-card";
import { SOURCE_COPY } from "@/app/bank-transactions/source-copy";
import BankHistoryCard from "@/components/bank-transactions/bank-history-card";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import TransactionSourceSwitch from "@/components/transactions/transaction-source-switch";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import type { BankTransactionRow } from "@/lib/bank-transaction";
import { useBankShare } from "../hooks/use-bank-share";

const STEPS = [
	"Press and hold a bank SMS.",
	"Tap Share and pick Personal Finance.",
	"Check it and tap Save.",
];

export default function BankShareClient({
	transactions,
	historyLimited,
	pendingBankCount,
}: {
	transactions: BankTransactionRow[];
	historyLimited: boolean;
	pendingBankCount: number;
}) {
	const { startTransition, pasteMessage } = useBankShare();
	const accepted = transactions.filter((t) => t.status !== "pending");

	return (
		<PageContainer className="max-w-4xl">
			<TransactionSourceSwitch active="bank" pendingCount={pendingBankCount} />
			<PageHeader
				title="Bank transactions"
				description={SOURCE_COPY.share.intro}
			/>
			<Card data-tour="bank-share">
				<CardHeader>
					<CardTitle>Add from a bank message</CardTitle>
					<CardDescription>
						Only the messages you share or paste are read.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-3">
					<ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
						{STEPS.map((step) => (
							<li key={step}>{step}</li>
						))}
					</ol>
					<p className="text-sm text-muted-foreground">
						No Share button? Copy the message and paste it here.
					</p>
					<Button onClick={pasteMessage} className="self-start max-md:h-11">
						Paste a message
					</Button>
				</CardContent>
			</Card>
			<div className="max-md:order-1">
				<PendingReviewCard
					transactions={transactions}
					startTransition={startTransition}
				/>
			</div>
			{accepted.length > 0 && (
				<div className="max-md:order-2">
					<BankHistoryCard transactions={accepted} limited={historyLimited} />
				</div>
			)}
		</PageContainer>
	);
}
