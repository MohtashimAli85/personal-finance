"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router";
import { updateTransactionColumn } from "@/app/actions/transaction/mutations";
import { Button } from "@/components/ui/button";
import { useTransactionSelection } from "@/context/transaction-selection-context";
import { useQueryParams } from "@/hooks/use-query-params";
import { toastOnError } from "@/lib/action-result";
import { dayLabel, groupByDate } from "@/lib/date";
import TransactionEditSheet from "./transaction-edit-sheet";
import TransactionMobileRow from "./transaction-mobile-row";
import TransactionsEmptyState from "./transactions-empty-state";
import { useDeleteTransactions } from "./use-delete-transactions";
import { useEditingTransaction } from "./use-editing-transaction";

export default function TransactionMobileList({
	transactions,
	hasMore,
	showAccount,
}: {
	transactions: TransactionRow[];
	hasMore: boolean;
	showAccount: boolean;
}) {
	const edit = useEditingTransaction(transactions);
	const { selectionMode } = useTransactionSelection();
	const { remove } = useDeleteTransactions();
	const { searchParams, setParams } = useQueryParams();
	const location = useLocation();
	const groups = useMemo(() => groupByDate(transactions), [transactions]);
	const sentinelRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const scrollKey = useMemo(() => {
		const params = new URLSearchParams(searchParams.toString());
		params.delete("limit");
		params.delete("new");
		return `${location.pathname}?${params.toString()}`;
	}, [location.pathname, searchParams]);

	useEffect(() => {
		void scrollKey;
		const container = listRef.current?.closest<HTMLElement>(
			"[data-mobile-scroll]",
		);
		if (container) container.scrollTo({ top: 0 });
		else window.scrollTo({ top: 0 });
	}, [scrollKey]);

	const loadMore = useCallback(() => {
		if (!hasMore) return;
		setParams({ limit: String(transactions.length + 50) });
	}, [hasMore, setParams, transactions.length]);

	useEffect(() => {
		if (!hasMore) return;
		const element = sentinelRef.current;
		if (!element) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) loadMore();
			},
			{ rootMargin: "200px" },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [hasMore, loadMore]);

	return (
		<div
			ref={listRef}
			className="pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:hidden"
		>
			{transactions.length === 0 ? (
				<div className="py-12">
					<TransactionsEmptyState />
				</div>
			) : (
				<>
					{groups.map((group) => (
						<section key={group.date}>
							<div className="sticky top-0 z-10 bg-background/95 px-0 py-2 text-sm font-medium text-muted-foreground backdrop-blur supports-[backdrop-filter]:bg-background/80">
								{dayLabel(group.date)}
							</div>
							{group.rows.map((tx) => (
								<TransactionMobileRow
									key={tx.id}
									tx={tx}
									showAccount={showAccount}
									selectionMode={selectionMode}
									onOpen={edit.open}
									onDelete={(id) => remove([id])}
									onToggleCleared={(row) =>
										void toastOnError(
											updateTransactionColumn({
												id: row.id,
												column: "status",
												value: row.status === "cleared" ? "pending" : "cleared",
											}),
										)
									}
								/>
							))}
						</section>
					))}
					{hasMore && (
						<div className="px-0 py-4">
							<div ref={sentinelRef} />
							<Button
								variant="outline"
								className="h-11 min-h-11 w-full"
								onClick={loadMore}
							>
								Load more
							</Button>
						</div>
					)}
				</>
			)}
			<TransactionEditSheet
				tx={edit.editing}
				showAccount={showAccount}
				onClose={edit.close}
			/>
		</div>
	);
}
