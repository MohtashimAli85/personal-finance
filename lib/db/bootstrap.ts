import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import {
	bootstrapDatabase,
	ensureIncomeGroupTrigger,
	normalizeCategoryGroupState,
} from "./bootstrap-shared";
import { db } from "./client";

export const migrationsFolder = () =>
	process.env.APP_MIGRATIONS_PATH ?? path.join(process.cwd(), "drizzle");

export const runMigrations = () => {
	migrate(db, { migrationsFolder: migrationsFolder() });
};

export { ensureIncomeGroupTrigger, normalizeCategoryGroupState };

let ready = false;

/**
 * Runs migrations and boot-time setup. Safe to call more than once - only the
 * first call does anything. Called from instrumentation.ts before the server
 * takes requests, and from createTestDb in tests.
 */
export const ensureDatabaseReady = async () => {
	if (ready) return;
	try {
		runMigrations();
		await bootstrapDatabase(db);
		ready = true;
	} catch (error) {
		console.error("Database bootstrap failed:", error);
		throw error;
	}
};
