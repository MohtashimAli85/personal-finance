"use client";

import { useState } from "react";
import AccountManageMenu from "@/components/accounts/account-manage-menu";
import { MobileBackLink } from "@/components/mobile-back-link";
import { Money } from "@/components/money";
import PageFigure from "@/components/page-figure";
import PageHeader from "@/components/page-header";
import ExportTransactions from "@/components/transactions/export-transactions";
import ImportTransactions from "@/components/transactions/import-transactions";
import { Table, TableBody, TableHeader } from "@/components/ui/table";
import TransactionProvider, {
	useTransactionContext,
} from "@/context/transaction-context";
import {
	TransactionSelectionProvider,
	useTransactionSelection,
} from "@/context/transaction-selection-context";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useIsMobile } from "@/hooks/use-mobile";
import { plural } from "@/lib/helper";
import type { TransactionRegisterData } from "@/lib/views/transactions";
import { AddTransactionButton, AddTransactionRow } from "./add-transaction";
import TransactionAccountSwitcherSheet from "./transaction-account-switcher-sheet";
import TransactionDraftSheet from "./transaction-draft-sheet";
import TransactionFilterSheet from "./transaction-filter-sheet";
import TransactionHead from "./transaction-head";
import TransactionList from "./transaction-list";
import TransactionMobileActionBar from "./transaction-mobile-action-bar";
import TransactionMobileList from "./transaction-mobile-list";
import TransactionSortSheet from "./transaction-sort-sheet";
import TransactionSourceSwitch from "./transaction-source-switch";
import TransactionToolbar from "./transaction-toolbar";
import TransactionsEmpty from "./transactions-empty";

export default function TransactionRegister(props: TransactionRegisterData) {
	return (
		<TransactionProvider key={props.searchParams.new} {...props.draft}>
			<TransactionSelectionProvider transactions={props.transactions}>
				<TransactionRegisterContent {...props} />
			</TransactionSelectionProvider>
		</TransactionProvider>
	);
}

function TransactionRegisterContent({
	title,
	description,
	balance,
	accountId,
	transactions,
	hasMore,
	totals,
	pendingBankCount,
}: TransactionRegisterData) {
	const isMobile = useIsMobile();
	const hasAccounts = useHasAccounts();
	const showAccountCell = !accountId;
	const { initializeTransaction } = useTransactionContext();
	const { selectionMode } = useTransactionSelection();
	const [accountSheetOpen, setAccountSheetOpen] = useState(false);
	const [filterSheetOpen, setFilterSheetOpen] = useState(false);
	const [sortSheetOpen, setSortSheetOpen] = useState(false);

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
			{!accountId && (
				<TransactionSourceSwitch active="all" pendingCount={pendingBankCount} />
			)}
			{isMobile && accountId && (
				<div className="flex items-center justify-between">
					<MobileBackLink />
					<AccountManageMenu accountId={accountId} />
				</div>
			)}

			{isMobile ? (
				<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
					<h1 className="min-w-0 truncate font-display text-xl font-semibold tracking-tight">
						{title}
					</h1>
					<div className="flex shrink-0 flex-wrap items-baseline gap-x-3 text-sm">
						<span className="text-muted-foreground">Balance</span>
						<Money value={balance} className="font-medium tabular-nums" />
						{totals.pending > 0 && (
							<span className="text-warning">+{totals.pending} pending</span>
						)}
					</div>
				</div>
			) : (
				<PageHeader
					title={title}
					description={description}
					figures={
						<>
							<PageFigure label="Balance">
								<Money value={balance} />
							</PageFigure>
							{totals.pending > 0 && (
								<PageFigure label="Pending review" className="text-warning">
									{totals.pending}
								</PageFigure>
							)}
						</>
					}
				>
					<ImportTransactions accountId={accountId} />
					<ExportTransactions accountId={accountId} />
					<AddTransactionButton />
				</PageHeader>
			)}

			{isMobile ? (
				<>
					<TransactionMobileList
						transactions={transactions}
						hasMore={hasMore}
						showAccount={showAccountCell}
					/>
					{!selectionMode && hasAccounts && (
						<div
							className="fixed inset-x-0 z-20 border-t bg-background/95 px-3 py-2 text-sm text-muted-foreground backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
							style={{ bottom: "calc(7.75rem + env(safe-area-inset-bottom))" }}
						>
							<div className="flex items-center justify-between gap-3">
								<span>{plural(totals.count, "transaction")}</span>
								<span className="flex gap-3">
									<span>
										In{" "}
										<Money value={totals.deposit} className="text-positive" />
									</span>
									<span>
										Out{" "}
										<Money value={totals.payment} className="text-foreground" />
									</span>
								</span>
							</div>
						</div>
					)}
					{hasAccounts && (
						<TransactionMobileActionBar
							accountId={accountId}
							onAdd={initializeTransaction}
							onOpenAccountSwitcher={() => setAccountSheetOpen(true)}
							onOpenFilter={() => setFilterSheetOpen(true)}
							onOpenSort={() => setSortSheetOpen(true)}
						/>
					)}
					<TransactionAccountSwitcherSheet
						open={accountSheetOpen}
						onOpenChange={setAccountSheetOpen}
						accountId={accountId}
					/>
					<TransactionFilterSheet
						open={filterSheetOpen}
						onOpenChange={setFilterSheetOpen}
					/>
					<TransactionSortSheet
						open={sortSheetOpen}
						onOpenChange={setSortSheetOpen}
					/>
				</>
			) : (
				<div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border">
					<TransactionToolbar totals={totals} />
					<div className="hidden min-h-0 flex-1 flex-col md:flex">
						<Table>
							<TableHeader>
								<TransactionHead showAccountCell={showAccountCell} />
							</TableHeader>
							<TableBody>
								<AddTransactionRow showAccountCell={showAccountCell} />
								<TransactionList
									transactions={transactions}
									hasMore={hasMore}
									showAccountCell={showAccountCell}
								/>
								{!transactions.length && (
									<TransactionsEmpty colSpan={showAccountCell ? 7 : 6} />
								)}
							</TableBody>
						</Table>
					</div>
				</div>
			)}

			<TransactionDraftSheet showAccount={showAccountCell} />
		</div>
	);
}
