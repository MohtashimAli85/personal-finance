import type Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/lib/db/schema";

type Method = "run" | "all" | "get" | "values";

export type ProxyExecResult = { rows: unknown };

export function createProxyDriver(
	sqlite: Database.Database,
	{ txTimeoutMs = 30_000 }: { txTimeoutMs?: number } = {},
) {
	let activeTx: number | null = null;
	let nextTxId = 1;
	let idleWaiters: Array<() => void> = [];
	let txTimer: ReturnType<typeof setTimeout> | null = null;
	let firstSql: string | null = null;
	let lastSql: string | null = null;

	function whenIdle(): Promise<void> {
		if (activeTx === null) return Promise.resolve();
		return new Promise((resolve) => {
			idleWaiters.push(resolve);
		});
	}

	function flushIdle() {
		const waiters = idleWaiters;
		idleWaiters = [];
		for (const waiter of waiters) waiter();
	}

	function clearTxTimer() {
		if (txTimer !== null) clearTimeout(txTimer);
		txTimer = null;
	}

	function resetTxSql() {
		firstSql = null;
		lastSql = null;
	}

	function touchTx(txId: number) {
		clearTxTimer();
		const timer = setTimeout(() => expireTx(txId), txTimeoutMs);
		timer.unref?.();
		txTimer = timer;
	}

	function expireTx(txId: number) {
		if (txId !== activeTx) return;
		const first = firstSql;
		const last = lastSql;
		try {
			sqlite.exec("ROLLBACK");
		} catch {}
		activeTx = null;
		txTimer = null;
		resetTxSql();
		flushIdle();
		console.warn(
			`[db] rolled back transaction ${txId} after ${txTimeoutMs}ms without activity; first: ${first?.slice(0, 160) ?? "none"}; last: ${last?.slice(0, 160) ?? "none"}`,
		);
	}

	function bind(params: unknown[]) {
		return params.map((value) => {
			if (value === undefined || value === null) return null;
			if (typeof value === "boolean") return value ? 1 : 0;
			if (typeof value === "number" || typeof value === "string") return value;
			if (typeof value === "bigint") return value;
			if (value instanceof Uint8Array) return value;
			return String(value);
		});
	}

	function runStatement(sql: string, params: unknown[], method: Method) {
		const statement = sqlite.prepare(sql);
		const bound = bind(params);
		if (method === "run") {
			statement.run(...bound);
			return { rows: [] as unknown[] };
		}
		if (method === "get") {
			const row = statement.raw(true).get(...bound) as unknown[] | undefined;
			return { rows: (row ?? null) as unknown[] };
		}
		const rows = statement.raw(true).all(...bound);
		return { rows };
	}

	async function execute(
		sql: string,
		params: unknown[],
		method: Method,
		txId?: number,
	): Promise<{ rows: never }> {
		if (txId !== undefined) {
			if (txId !== activeTx) throw new Error(`unknown transaction ${txId}`);
			touchTx(txId);
			firstSql ??= sql;
			lastSql = sql;
			return runStatement(sql, params, method) as { rows: never };
		}
		await whenIdle();
		return runStatement(sql, params, method) as { rows: never };
	}

	async function begin(): Promise<number> {
		await whenIdle();
		sqlite.exec("BEGIN IMMEDIATE");
		const id = nextTxId++;
		activeTx = id;
		resetTxSql();
		touchTx(id);
		return id;
	}

	function commit(txId: number) {
		if (txId !== activeTx) throw new Error(`unknown transaction ${txId}`);
		sqlite.exec("COMMIT");
		clearTxTimer();
		activeTx = null;
		resetTxSql();
		flushIdle();
	}

	function rollback(txId: number) {
		if (txId !== activeTx) throw new Error(`unknown transaction ${txId}`);
		try {
			sqlite.exec("ROLLBACK");
		} catch {}
		clearTxTimer();
		activeTx = null;
		resetTxSql();
		flushIdle();
	}

	const db = drizzle((sql, params, method) => execute(sql, params, method), {
		schema,
	});

	type Executor = typeof db;

	let transactionQueue: Promise<unknown> = Promise.resolve();

	function withTransaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
		const run = async (): Promise<T> => {
			const txId = await begin();
			const tx = drizzle(
				(sql, params, method) => execute(sql, params, method, txId),
				{ schema },
			);
			try {
				const result = await fn(tx);
				commit(txId);
				return result;
			} catch (error) {
				rollback(txId);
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

	return {
		db,
		schema,
		sqlite,
		execute,
		begin,
		commit,
		rollback,
		withTransaction,
		isIdle: () => activeTx === null,
	};
}

export type ProxyDriver = ReturnType<typeof createProxyDriver>;
export type Executor = ProxyDriver["db"];
