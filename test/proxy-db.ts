import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { sqlite } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";

type Method = "run" | "all" | "get" | "values";

export { sqlite };
export { schema };

let activeTx: number | null = null;
let nextTxId = 1;
let idleWaiters: Array<() => void> = [];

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
	return id;
}

function commit(txId: number) {
	if (txId !== activeTx) throw new Error(`unknown transaction ${txId}`);
	sqlite.exec("COMMIT");
	activeTx = null;
	flushIdle();
}

function rollback(txId: number) {
	if (txId !== activeTx) throw new Error(`unknown transaction ${txId}`);
	try {
		sqlite.exec("ROLLBACK");
	} catch {}
	activeTx = null;
	flushIdle();
}

export const db: SqliteRemoteDatabase<typeof schema> = drizzle(
	(sql, params, method) => execute(sql, params, method),
	{ schema },
);

export type Executor = typeof db;

let transactionQueue: Promise<unknown> = Promise.resolve();

export function withTransaction<T>(
	fn: (tx: Executor) => Promise<T>,
): Promise<T> {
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
