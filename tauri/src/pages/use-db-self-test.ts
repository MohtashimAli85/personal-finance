import { eq, sql } from "drizzle-orm";
import { useCallback, useState } from "react";
import { app_settings } from "@/lib/db/schema";
import { db, getDbStatus, withTransaction } from "@/tauri/src/db/client";
import { loadMigrations, migrate } from "@/tauri/src/db/migrate";

type CheckStatus = "idle" | "running" | "pass" | "fail";

export type SelfTestCheck = {
	id: string;
	label: string;
	status: CheckStatus;
	detail?: string;
};

type Result = { status: CheckStatus; detail?: string };

const initialChecks: SelfTestCheck[] = [
	{ id: "status", label: "Encrypted database status", status: "idle" },
	{ id: "migrations", label: "Migrations apply and re-run", status: "idle" },
	{
		id: "integer",
		label: "Integer cents survive a round trip",
		status: "idle",
	},
	{ id: "rollback", label: "A thrown transaction rolls back", status: "idle" },
	{ id: "isolation", label: "Reads wait out of transactions", status: "idle" },
	{
		id: "concurrency",
		label: "Concurrent writes stay consistent",
		status: "idle",
	},
	{
		id: "constraint",
		label: "Constraint failures are readable",
		status: "idle",
	},
	{
		id: "get-missing",
		label: "get() with no match is undefined",
		status: "idle",
	},
	{
		id: "get-match",
		label: "get() with a match returns a typed object",
		status: "idle",
	},
	{
		id: "concurrent-transactions",
		label: "Concurrent transactions succeed in order",
		status: "idle",
	},
];

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function deferred<T = void>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((resolver) => {
		resolve = resolver;
	});
	return { promise, resolve };
}

async function setupTable() {
	await db.run(sql`DROP TABLE IF EXISTS __tauri_self_test`);
	await db.run(
		sql`CREATE TABLE __tauri_self_test (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, label TEXT UNIQUE)`,
	);
}

async function checkStatus(): Promise<Result> {
	const status = await getDbStatus();
	if (status.cipher_version === "dev-bridge") {
		return {
			status: "pass",
			detail: `${status.path} · dev bridge (plain SQLite)`,
		};
	}
	if (!status.encrypted || !status.cipher_version) {
		return {
			status: "fail",
			detail: "database is not encrypted or has no cipher version",
		};
	}
	return {
		status: "pass",
		detail: `${status.path} · SQLCipher ${status.cipher_version}`,
	};
}

async function checkMigrations(): Promise<Result> {
	const first = await migrate();
	const second = await migrate();
	const rows = await db.values<[number]>(
		sql`SELECT count(*) FROM "__drizzle_migrations"`,
	);
	const total = (await loadMigrations()).length;
	if (second !== 0 || Number(rows[0]?.[0]) !== total) {
		return {
			status: "fail",
			detail: `first ${first}, second ${second}, stored ${rows[0]?.[0] ?? "?"}, expected ${total}`,
		};
	}
	return {
		status: "pass",
		detail: `${total} migrations present, re-run applied ${second}`,
	};
}

async function checkInteger(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	await db.run(
		sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('cents', 9007199254740991, 'cents')`,
	);
	const rows = await db.values<[number]>(
		sql`SELECT amount FROM __tauri_self_test WHERE id = 'cents'`,
	);
	if (Number(rows[0]?.[0]) !== 9007199254740991) {
		return { status: "fail", detail: `read back ${String(rows[0]?.[0])}` };
	}
	return { status: "pass", detail: "9007199254740991 cents" };
}

async function checkRollback(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	try {
		await withTransaction(async (tx) => {
			await tx.run(
				sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('rollback', 1, 'rollback')`,
			);
			throw new Error("deliberate rollback");
		});
	} catch {}
	const rows = await db.values<[number]>(
		sql`SELECT count(*) FROM __tauri_self_test WHERE id = 'rollback'`,
	);
	if (Number(rows[0]?.[0]) !== 0) {
		return { status: "fail", detail: "row survived the failed transaction" };
	}
	return { status: "pass", detail: "row absent after throw" };
}

async function checkIsolation(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	const started = deferred();
	const released = deferred();
	const transaction = withTransaction(async (tx) => {
		await tx.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('isolation', 1, 'isolation')`,
		);
		started.resolve();
		await released.promise;
		throw new Error("rollback after read");
	});
	await started.promise;
	const read = db.values<[number]>(
		sql`SELECT count(*) FROM __tauri_self_test WHERE id = 'isolation'`,
	);
	const waited = await Promise.race([
		read.then(() => false),
		sleep(100).then(() => true),
	]);
	released.resolve();
	await transaction.catch(() => undefined);
	const rows = await read;
	if (!waited || Number(rows[0]?.[0]) !== 0) {
		return {
			status: "fail",
			detail: waited
				? `read returned ${String(rows[0]?.[0])} instead of 0`
				: "read did not wait for the transaction",
		};
	}
	return { status: "pass", detail: "uncommitted row was never visible" };
}

async function checkConcurrency(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	const started = deferred();
	const released = deferred();
	const longTransaction = withTransaction(async (tx) => {
		await tx.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('long', 1, 'long')`,
		);
		started.resolve();
		await released.promise;
	});
	await started.promise;
	const inserts = Array.from({ length: 20 }, (_, index) =>
		db.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES (${`concurrent-${index}`}, ${index + 1}, ${`concurrent-${index}`})`,
		),
	);
	const completedEarly = await Promise.race([
		Promise.all(inserts).then(() => true),
		sleep(100).then(() => false),
	]);
	released.resolve();
	await longTransaction;
	await Promise.all(inserts);
	const rows = await db.values<[number]>(
		sql`SELECT count(*) FROM __tauri_self_test`,
	);
	if (completedEarly || Number(rows[0]?.[0]) !== 21) {
		return {
			status: "fail",
			detail: completedEarly
				? "concurrent inserts did not queue"
				: `expected 21 rows, got ${String(rows[0]?.[0])}`,
		};
	}
	return { status: "pass", detail: "21 rows after the queued writes" };
}

async function checkConstraint(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	let message = "";
	try {
		await db.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('a', 1, 'same'), ('b', 2, 'same')`,
		);
	} catch (error) {
		message =
			error instanceof Error
				? `${error.message} ${String((error as { cause?: unknown }).cause ?? "")}`
				: String(error);
	}
	if (!/UNIQUE constraint failed/i.test(message)) {
		return { status: "fail", detail: message || "no error was returned" };
	}
	return { status: "pass", detail: message };
}

async function checkGetNoRow(): Promise<Result> {
	const key = "__tauri_self_test_missing__";
	const result = await db
		.select()
		.from(app_settings)
		.where(eq(app_settings.key, key))
		.get();
	if (result !== undefined) {
		return {
			status: "fail",
			detail: `expected undefined, got ${String(result)}`,
		};
	}
	return { status: "pass", detail: "get() returned undefined" };
}

async function checkGetMatch(): Promise<Result> {
	const key = "__tauri_self_test_get__";
	const value = "typed";
	await db.run(sql`DELETE FROM app_settings WHERE key = ${key}`);
	await db.run(
		sql`INSERT INTO app_settings (key, value) VALUES (${key}, ${value})`,
	);
	const result = await db
		.select()
		.from(app_settings)
		.where(eq(app_settings.key, key))
		.get();
	await db.run(sql`DELETE FROM app_settings WHERE key = ${key}`);
	if (result?.key !== key || result?.value !== value) {
		return { status: "fail", detail: JSON.stringify(result) };
	}
	return { status: "pass", detail: `key=${result.key} value=${result.value}` };
}

async function checkConcurrentTransactions(): Promise<Result> {
	await db.run(sql`DELETE FROM __tauri_self_test`);
	const order: string[] = [];
	const first = withTransaction(async (tx) => {
		await tx.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('tx-a', 1, 'tx-a')`,
		);
		order.push("first");
	});
	const second = withTransaction(async (tx) => {
		await tx.run(
			sql`INSERT INTO __tauri_self_test (id, amount, label) VALUES ('tx-b', 1, 'tx-b')`,
		);
		order.push("second");
	});
	await Promise.all([first, second]);
	const rows = await db.values<[string]>(
		sql`SELECT id FROM __tauri_self_test WHERE id IN ('tx-a', 'tx-b') ORDER BY id`,
	);
	await db.run(sql`DELETE FROM __tauri_self_test`);
	if (order[0] !== "first" || order[1] !== "second" || rows.length !== 2) {
		return {
			status: "fail",
			detail: `order=${order.join(",")} rows=${rows.length}`,
		};
	}
	return { status: "pass", detail: "first then second, 2 rows" };
}

export function useDbSelfTest() {
	const [checks, setChecks] = useState(initialChecks);
	const [running, setRunning] = useState(false);

	const update = useCallback((id: string, patch: Partial<SelfTestCheck>) => {
		setChecks((current) =>
			current.map((check) =>
				check.id === id ? { ...check, ...patch } : check,
			),
		);
	}, []);

	const run = useCallback(async () => {
		setRunning(true);
		setChecks(initialChecks.map((check) => ({ ...check, status: "running" })));
		try {
			await setupTable();
			const runners = [
				["status", checkStatus],
				["migrations", checkMigrations],
				["integer", checkInteger],
				["rollback", checkRollback],
				["isolation", checkIsolation],
				["concurrency", checkConcurrency],
				["constraint", checkConstraint],
				["get-missing", checkGetNoRow],
				["get-match", checkGetMatch],
				["concurrent-transactions", checkConcurrentTransactions],
			] as const;
			for (const [id, runner] of runners) {
				update(id, { status: "running" });
				const result = await runner();
				update(id, result);
			}
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			setChecks((current) =>
				current.map((check) => ({ ...check, status: "fail", detail })),
			);
		} finally {
			await db
				.run(sql`DROP TABLE IF EXISTS __tauri_self_test`)
				.catch(() => undefined);
			setRunning(false);
		}
	}, [update]);

	return { checks, running, run };
}
