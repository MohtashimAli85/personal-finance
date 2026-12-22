"use client";

import { Inbox, RefreshCw } from "lucide-react";
import type {
	BankSenderConfig,
	UnparsedEmail,
} from "@/app/actions/bank/sender-config";
import BankHistoryCard from "@/components/bank-transactions/bank-history-card";
import BrandLoader from "@/components/brand-loader";
import { Money } from "@/components/money";
import PageContainer from "@/components/page-container";
import PageFigure from "@/components/page-figure";
import PageHeader from "@/components/page-header";
import TransactionSourceSwitch from "@/components/transactions/transaction-source-switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import type { BankTransactionRow } from "@/lib/bank-transaction";
import AiSetupAlert from "./ai-setup-alert";
import BankTransactionsHeader from "./bank-transactions-header";
import BankTransactionsSkeleton from "./bank-transactions-skeleton";
import ConnectCard from "./connect-card";
import PendingReviewCard from "./pending-review-card";
import SendersSheet from "./senders-sheet";
import SmsAccessCard from "./sms-access-card";
import { type BankSource, SOURCE_COPY } from "./source-copy";
import UnparsedCard from "./unparsed-card";
import { useBankSync } from "./use-bank-sync";
import { useMonthSpent } from "./use-month-spent";
import { useSendersSheet } from "./use-senders-sheet";
import { useSmsAccess } from "./use-sms-access";

const TITLE = "Bank transactions";

export default function BankTransactionsClient({
	transactions,
	historyLimited,
	configured,
	email,
	senderConfigs,
	unparsed,
	lastSyncAt = null,
	pendingBankCount,
	mailSyncAvailable = true,
	autoSync = false,
	source = "gmail",
	aiReady = true,
}: {
	transactions: BankTransactionRow[];
	historyLimited: boolean;
	configured: boolean;
	email: string | null;
	senderConfigs: BankSenderConfig[];
	unparsed: UnparsedEmail[];
	lastSyncAt?: number | null;
	pendingBankCount: number;
	mailSyncAvailable?: boolean;
	autoSync?: boolean;
	source?: BankSource;
	aiReady?: boolean;
}) {
	const copy = SOURCE_COPY[source];
	const isSms = source === "sms";
	const sms = useSmsAccess(isSms);
	const connected = isSms ? sms.granted === true : configured;
	const activeSenders = senderConfigs.filter((c) => c.enabled).length;
	const { isPending, isRefining, startTransition, sync } = useBankSync(
		autoSync
			? {
					staleMs: 5 * 60 * 1000,
					lastSyncAt,
					enabled: connected && activeSenders > 0,
				}
			: null,
		source,
	);
	const monthSpent = useMonthSpent(transactions);
	const senders = useSendersSheet();
	const accepted = transactions.filter((t) => t.status !== "pending");

	if (isSms && sms.granted === null)
		return (
			<>
				<TransactionSourceSwitch
					active="bank"
					pendingCount={pendingBankCount}
				/>
				<BankTransactionsSkeleton />
			</>
		);

	if (!connected) {
		return (
			<PageContainer className="max-w-4xl">
				<TransactionSourceSwitch
					active="bank"
					pendingCount={pendingBankCount}
				/>
				<PageHeader title={TITLE} description={copy.intro} />
				{isSms ? (
					sms.granted === false && <SmsAccessCard onAllow={sms.allow} />
				) : (
					<ConnectCard available={mailSyncAvailable} />
				)}
			</PageContainer>
		);
	}

	return (
		<PageContainer className="max-w-4xl">
			<TransactionSourceSwitch active="bank" pendingCount={pendingBankCount} />
			<BankTransactionsHeader
				title={TITLE}
				mobileTitle="Bank alerts"
				description={
					activeSenders > 0
						? `Reading alerts from ${activeSenders === 1 ? "1 sender" : `${activeSenders} senders`}`
						: "No active senders"
				}
				figures={
					<>
						{pendingBankCount > 0 && (
							<PageFigure label="To review" className="text-warning">
								{pendingBankCount}
							</PageFigure>
						)}
						<PageFigure label="Spent this month">
							<Money value={monthSpent} />
						</PageFigure>
					</>
				}
			>
				<SendersSheet
					source={source}
					email={email}
					configs={senderConfigs}
					open={senders.open}
					onOpenChange={senders.setOpen}
				/>
				<Button
					data-tour="bank-sync"
					onClick={sync}
					disabled={!mailSyncAvailable || isPending || activeSenders === 0}
					className="max-md:h-11"
				>
					{isPending ? <Spinner /> : <RefreshCw />}
					{isPending ? (
						"Syncing…"
					) : (
						<span>
							Sync<span className="max-sm:sr-only"> {copy.syncNoun}</span>
						</span>
					)}
				</Button>
			</BankTransactionsHeader>

			{!isSms && !mailSyncAvailable && (
				<Alert>
					<AlertDescription>
						<p>Mail sync isn&apos;t available in this app yet.</p>
					</AlertDescription>
				</Alert>
			)}

			{isSms && !aiReady && (
				<div className="max-md:order-3">
					<AiSetupAlert />
				</div>
			)}

			{isRefining && (
				<p className="-mt-2 flex items-center gap-2 text-sm text-muted-foreground">
					<BrandLoader />
					Improving transaction names with AI…
				</p>
			)}

			<div className="max-md:order-2">
				<UnparsedCard emails={unparsed} source={source} />
			</div>

			<div className="max-md:order-1">
				<PendingReviewCard
					transactions={transactions}
					startTransition={startTransition}
				/>
			</div>

			{accepted.length > 0 && (
				<div className="max-md:order-4">
					<BankHistoryCard transactions={accepted} limited={historyLimited} />
				</div>
			)}

			{transactions.length === 0 && (
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Inbox />
						</EmptyMedia>
						<EmptyTitle>
							{activeSenders > 0 ? "Nothing imported yet" : "Add a bank sender"}
						</EmptyTitle>
						<EmptyDescription>
							{activeSenders > 0 ? copy.syncHint : copy.senderHint}
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						{activeSenders > 0 ? (
							<Button onClick={sync} disabled={!mailSyncAvailable || isPending}>
								{isPending ? <Spinner /> : <RefreshCw />}
								Sync {copy.syncNoun}
							</Button>
						) : (
							<Button onClick={senders.show}>Add a sender</Button>
						)}
						{!isSms && !mailSyncAvailable && (
							<p className="text-sm text-muted-foreground">
								Mail sync isn&apos;t available in this app yet.
							</p>
						)}
					</EmptyContent>
				</Empty>
			)}
		</PageContainer>
	);
}
