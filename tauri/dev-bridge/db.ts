import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { createProxyDriver } from "@/lib/db/proxy-core";

const dbPath = process.env.PF_DEV_BRIDGE_DB;
if (!dbPath) {
	throw new Error("PF_DEV_BRIDGE_DB is not set");
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
sqlite.pragma("busy_timeout = 5000");

const driver = createProxyDriver(sqlite);

export * as schema from "@/lib/db/schema";
export const db = driver.db;
export type Executor = typeof db;
export const withTransaction = driver.withTransaction;
export const dbBegin = driver.begin;
export const dbCommit = driver.commit;
export const dbRollback = driver.rollback;
export const dbExecute = driver.execute;
export const dbIsIdle = driver.isIdle;

export function dbStatus() {
	return {
		path: dbPath,
		encrypted: false,
		cipher_version: "dev-bridge",
	};
}
