import { useCallback, useState } from "react";
import { countAccountTransactions, getAccounts } from "@/lib/account";
import { db } from "@/lib/db";
import { categories } from "@/lib/db/schema";
import { addTransactionFromText } from "@/lib/quick-add/add";
import { getTransactions, getTransactionTotals } from "@/lib/transaction";
import { deleteTransactionRecords } from "@/lib/transaction-mutations";

export type BenchmarkRow = {
	name: string;
	medianMs: number;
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

export function usePilotBenchmark() {
	const [rows, setRows] = useState<BenchmarkRow[]>([]);
	const [running, setRunning] = useState(false);

	const run = useCallback(async () => {
		setRunning(true);
		try {
			const accounts = await getAccounts();
			// getAccounts
			const getAccountsTimes: number[] = [];
			for (let i = 0; i < 5; i++) {
				getAccountsTimes.push(await time(() => getAccounts()));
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

			setRows([
				{ name: "getAccounts", medianMs: median(getAccountsTimes) },
				{
					name: "transactions page",
					medianMs: txPageTimes.length ? median(txPageTimes) : 0,
				},
				{ name: "quick-add + undo", medianMs: median(quickAddTimes) },
			]);
		} finally {
			setRunning(false);
		}
	}, []);

	return { rows, running, run };
}
