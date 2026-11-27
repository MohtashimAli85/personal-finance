import { useCallback, useState } from "react";
import { countAccountTransactions, getAccounts } from "@/lib/account";
import { db, withTransaction } from "@/lib/db";
import { categories, transactions } from "@/lib/db/schema";
import { addTransactionFromText } from "@/lib/quick-add/add";
import { getTransactions, getTransactionTotals } from "@/lib/transaction";
import { deleteTransactionRecords } from "@/lib/transaction-mutations";

export type BenchmarkSample = {
	name: string;
	times: number[];
	medianMs: number;
	minMs: number;
	maxMs: number;
	rowCount?: number;
};

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	if (sorted.length % 2 === 0) {
		return (sorted[mid - 1] + sorted[mid]) / 2;
	}
	return sorted[mid];
}

async function time(fn: () => Promise<unknown>): Promise<number> {
	const start = performance.now();
	await fn();
	return performance.now() - start;
}

function sample(
	name: string,
	times: number[],
	rowCount?: number,
): BenchmarkSample {
	return {
		name,
		times,
		medianMs: times.length ? median(times) : 0,
		minMs: times.length ? Math.min(...times) : 0,
		maxMs: times.length ? Math.max(...times) : 0,
		rowCount,
	};
}

export function usePilotBenchmark() {
	const [rows, setRows] = useState<BenchmarkSample[]>([]);
	const [running, setRunning] = useState(false);

	const run = useCallback(async (): Promise<BenchmarkSample[]> => {
		setRunning(true);
		try {
			const accounts = await getAccounts();

			// accounts list with balances
			const accountsTimes: number[] = [];
			for (let i = 0; i < 5; i++) {
				accountsTimes.push(await time(() => getAccounts()));
			}

			// account with most transactions
			let targetId: string | null = null;
			let max = -1;
			for (const account of accounts) {
				const count = await countAccountTransactions(account.id);
				if (count > max) {
					max = count;
					targetId = account.id;
				}
			}

			// transactions list (first page)
			const txListTimes: number[] = [];
			let firstPageRows = 0;
			for (let i = 0; i < 5; i++) {
				if (targetId) {
					const start = performance.now();
					const page = await getTransactions({
						accountId: targetId as string,
						limit: "50",
					});
					txListTimes.push(performance.now() - start);
					firstPageRows = page.data.length;
				}
			}

			// transactions list (next page)
			const txNextTimes: number[] = [];
			let nextPageRows = 0;
			for (let i = 0; i < 5; i++) {
				if (targetId) {
					const start = performance.now();
					const page = await getTransactions({
						accountId: targetId as string,
						limit: "50",
						offset: "50",
					});
					txNextTimes.push(performance.now() - start);
					nextPageRows = page.data.length;
				}
			}

			// transactions page (list + totals) - existing
			const txPageTimes: number[] = [];
			for (let i = 0; i < 5; i++) {
				if (targetId) {
					txPageTimes.push(
						await time(async () => {
							await getTransactions({
								accountId: targetId as string,
								limit: "50",
							});
							await getTransactionTotals({ accountId: targetId as string });
						}),
					);
				}
			}

			const categoryRows = await db.select().from(categories).limit(1);
			const categoryName = categoryRows[0]?.name ?? "food";
			const quickAddTimes: number[] = [];
			for (let i = 0; i < 5; i++) {
				quickAddTimes.push(
					await time(async () => {
						const payload = await addTransactionFromText(`100 ${categoryName}`);
						await deleteTransactionRecords([payload.id]);
					}),
				);
			}

			// 50-row insert inside withTransaction, rolled back
			const insert50Times: number[] = [];
			for (let i = 0; i < 5; i++) {
				insert50Times.push(
					await time(async () => {
						try {
							await withTransaction(async (tx) => {
								for (let j = 0; j < 50; j++) {
									await tx
										.insert(transactions)
										.values({
											id: crypto.randomUUID(),
											account_id: targetId ?? accounts[0]?.id ?? "",
											payment: 100,
											date: "2026-10-01",
										})
										.run();
								}
								throw new Error("rollback");
							});
						} catch {
							// expected rollback
						}
					}),
				);
			}

			const samples = [
				sample("accounts list (with balances)", accountsTimes, accounts.length),
				sample("transactions list (first page)", txListTimes, firstPageRows),
				sample("transactions list (next page)", txNextTimes, nextPageRows),
				sample("transactions page (list + totals)", txPageTimes),
				sample("quick-add + undo", quickAddTimes, 1),
				sample(
					"withTransaction 50-row insert (rolled back)",
					insert50Times,
					50,
				),
			];

			setRows(samples);
			return samples;
		} finally {
			setRunning(false);
		}
	}, []);

	return { rows, running, run };
}
