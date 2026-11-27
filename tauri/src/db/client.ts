import { invoke } from "@tauri-apps/api/core";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/lib/db/schema";

type Method = "run" | "all" | "get" | "values";

type ExecResult = { rows: unknown };

export type DbStatus = {
	path: string;
	encrypted: boolean;
	cipher_version: string;
};

const execute = async (
	sql: string,
	params: unknown[],
	method: Method,
	txId?: number,
) => {
	const result = await invoke<ExecResult>("db_exec", {
		sql,
		params,
		method,
		txId,
	});
	return { rows: result.rows as never };
};

export const db = drizzle(execute, { schema });

export type Executor = typeof db;

let transactionQueue: Promise<unknown> = Promise.resolve();

export function withTransaction<T>(
	fn: (tx: Executor) => Promise<T>,
): Promise<T> {
	const run = async (): Promise<T> => {
		let txId: number | null = null;
		try {
			txId = await invoke<number>("db_begin");
			const tx = drizzle(
				(sql, params, method) =>
					execute(sql, params, method, txId ?? undefined),
				{ schema },
			);
			const result = await fn(tx);
			await invoke("db_commit", { txId });
			return result;
		} catch (error) {
			if (txId !== null) {
				await invoke("db_rollback", { txId }).catch(() => undefined);
			}
			throw error;
		}
	};
	const result = transactionQueue.then(run, run);
	transactionQueue = result.then(
		() => undefined,
		() => undefined,
	);
	return result;
}

export function getDbStatus() {
	return invoke<DbStatus>("db_status");
}
