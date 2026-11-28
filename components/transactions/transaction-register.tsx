import { Money } from "@/components/money";
import PageFigure from "@/components/page-figure";
import PageHeader from "@/components/page-header";
import ExportTransactions from "@/components/transactions/export-transactions";
import ImportTransactions from "@/components/transactions/import-transactions";
import { Table, TableBody, TableHeader } from "@/components/ui/table";
import TransactionProvider from "@/context/transaction-context";
import { TransactionSelectionProvider } from "@/context/transaction-selection-context";
import type { TransactionRegisterData } from "@/lib/views/transactions";
import { AddTransactionButton, AddTransactionRow } from "./add-transaction";
import TransactionDraftSheet from "./transaction-draft-sheet";
import TransactionHead from "./transaction-head";
import TransactionList from "./transaction-list";
import TransactionMobileList from "./transaction-mobile-list";
import TransactionToolbar from "./transaction-toolbar";
import TransactionsEmpty from "./transactions-empty";

export default function TransactionRegister({
	title,
	description,
	balance,
	accountId,
	searchParams,
	draft,
	transactions,
	hasMore,
	totals,
}: TransactionRegisterData) {
	const showAccountCell = !accountId;

	return (
		<TransactionProvider key={searchParams.new} {...draft}>
			<TransactionSelectionProvider transactions={transactions}>
				<div className="flex min-h-0 flex-1 flex-col gap-4">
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
						<TransactionMobileList
							transactions={transactions}
							hasMore={hasMore}
							showAccount={showAccountCell}
						/>
						<TransactionDraftSheet showAccount={showAccountCell} />
					</div>
				</div>
			</TransactionSelectionProvider>
		</TransactionProvider>
	);
}
