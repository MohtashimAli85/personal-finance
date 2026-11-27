import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export const dbPath =
	process.env.APP_DB_PATH ?? path.join(process.cwd(), "db.sqlite");
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
	fs.mkdirSync(dbDir, { recursive: true });
}

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle({ client: sqlite, schema });
export { sqlite };

export type Executor = typeof db;

let transactionQueue: Promise<unknown> = Promise.resolve();

export function withTransaction<T>(
	fn: (tx: Executor) => Promise<T>,
): Promise<T> {
	const run = async (): Promise<T> => {
		sqlite.exec("BEGIN IMMEDIATE");
		try {
			const result = await fn(db);
			sqlite.exec("COMMIT");
			return result;
		} catch (error) {
			try {
				sqlite.exec("ROLLBACK");
			} catch {}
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
