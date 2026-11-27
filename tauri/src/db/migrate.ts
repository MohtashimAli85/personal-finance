import { sql } from "drizzle-orm";
import { withTransaction } from "./client";

type Migration = {
	sql: string[];
	bps: boolean;
	folderMillis: number;
	hash: string;
};

type JournalEntry = {
	tag: string;
	when: number;
	breakpoints: boolean;
};

type Journal = {
	entries: JournalEntry[];
};

const files = import.meta.glob("../../../drizzle/*.sql", {
	query: "?raw",
	eager: true,
	import: "default",
}) as Record<string, string>;

const journal = (await import("../../../drizzle/meta/_journal.json"))
	.default as Journal;

const sha256 = async (value: string) => {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(value),
	);
	return Array.from(new Uint8Array(digest))
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
};

export async function buildMigrations(
	files: Record<string, string>,
	entries: JournalEntry[],
): Promise<Migration[]> {
	const byName = new Map(
		Object.entries(files).map(([path, content]) => [
			path.split("/").pop() ?? "",
			content,
		]),
	);
	return Promise.all(
		entries.map(async (entry) => {
			const content = byName.get(`${entry.tag}.sql`);
			if (content === undefined) {
				throw new Error(
					`No file ${entry.tag}.sql found for migration ${entry.tag}`,
				);
			}
			return {
				sql: content.split("--> statement-breakpoint"),
				bps: entry.breakpoints,
				folderMillis: entry.when,
				hash: await sha256(content),
			};
		}),
	);
}

export async function loadMigrations() {
	return buildMigrations(files, journal.entries);
}

export async function migrate() {
	const migrations = await loadMigrations();
	return withTransaction(async (tx) => {
		await tx.run(
			sql`CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
		);
		const rows = await tx.values<[number, string, number]>(
			sql`SELECT id, hash, created_at FROM "__drizzle_migrations" ORDER BY created_at DESC LIMIT 1`,
		);
		const last = rows[0];
		let applied = 0;
		for (const migration of migrations) {
			if (!last || Number(last[2]) < migration.folderMillis) {
				for (const statement of migration.sql) {
					await tx.run(sql.raw(statement));
				}
				await tx.run(
					sql`INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (${migration.hash}, ${migration.folderMillis})`,
				);
				applied += 1;
			}
		}
		return applied;
	});
}
