import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const SECRET_SETTINGS_KEYS = [
	"groq_api_key",
	"gemini_api_key",
	"anthropic_api_key",
	"openai_api_key",
	"mail_app_password",
];
const MIGRATIONS_TABLE = "__drizzle_migrations";
const BACKUP_META_TABLE = "__pf_backup_meta";
const WRONG_PASSPHRASE =
	"wrong passphrase or this is not a personal-finance backup";
const MIN_PASSPHRASE_LENGTH = 8;

type Sqlite = InstanceType<typeof Database>;

type Column = { name: string; sqlType: string };

function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

function tempCopy(sourcePath: string): { root: string; copy: string } {
	if (!fs.existsSync(sourcePath))
		throw new Error(`source database not found: ${sourcePath}`);
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "pf-bridge-import-"));
	const copy = path.join(root, "source.sqlite");
	fs.copyFileSync(sourcePath, copy);
	const fileName = path.basename(sourcePath);
	for (const suffix of ["wal", "shm"]) {
		const sibling = path.join(
			path.dirname(sourcePath),
			`${fileName}-${suffix}`,
		);
		if (fs.existsSync(sibling)) fs.copyFileSync(sibling, `${copy}-${suffix}`);
	}
	return { root, copy };
}

const INCOME_TRIGGER = `CREATE TRIGGER IF NOT EXISTS prevent_income_group_delete
BEFORE DELETE ON category_group
WHEN OLD.is_income = 1
BEGIN
  SELECT RAISE(ABORT, 'Income group cannot be deleted');
END;`;
const DROP_INCOME_TRIGGER =
	"DROP TRIGGER IF EXISTS prevent_income_group_delete";

function quoteIdent(name: string): string {
	return `"${name.replace(/"/g, '""')}"`;
}

function tableNames(sqlite: Sqlite, schema: string): string[] {
	return (
		sqlite
			.prepare(
				`SELECT name FROM ${quoteIdent(schema)}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != ? ORDER BY name`,
			)
			.all(MIGRATIONS_TABLE) as { name: string }[]
	).map((row) => row.name);
}

function targetUserTables(sqlite: Sqlite): string[] {
	return tableNames(sqlite, "main");
}

function tableColumns(sqlite: Sqlite, schema: string, table: string): Column[] {
	return (
		sqlite
			.prepare(`PRAGMA ${quoteIdent(schema)}.table_info(${quoteIdent(table)})`)
			.all() as { name: string; type: string }[]
	).map((row) => ({ name: row.name, sqlType: row.type ?? "" }));
}

function sourceTableExists(
	sqlite: Sqlite,
	schema: string,
	table: string,
): boolean {
	const row = sqlite
		.prepare(
			`SELECT count(*) AS c FROM ${quoteIdent(schema)}.sqlite_master WHERE type = 'table' AND name = ?`,
		)
		.get(table) as { c: number } | undefined;
	return (row?.c ?? 0) > 0;
}

function readMigrations(
	sqlite: Sqlite,
	schema: string,
): { hash: string; created_at: number }[] {
	if (!sourceTableExists(sqlite, schema, MIGRATIONS_TABLE)) return [];
	return sqlite
		.prepare(
			`SELECT hash, created_at FROM ${quoteIdent(schema)}.${MIGRATIONS_TABLE}`,
		)
		.all() as { hash: string; created_at: number }[];
}

function checkSourceMigrations(sqlite: Sqlite): void {
	const source = readMigrations(sqlite, "old");
	const target = readMigrations(sqlite, "main");
	for (const migration of source) {
		if (
			!target.some(
				(known) =>
					known.hash === migration.hash &&
					Number(known.created_at) === Number(migration.created_at),
			)
		) {
			throw new Error(
				`source has migration ${migration.hash} target doesn't know; newer source migrations are not supported`,
			);
		}
	}
}

function integerAffinity(sqlType: string): boolean {
	return sqlType.toUpperCase().includes("INT");
}

function appSettingsFilter(schema: string): string {
	return ` WHERE ${quoteIdent(schema)}.app_settings.key NOT IN (${SECRET_SETTINGS_KEYS.map((k) => `'${k}'`).join(", ")})`;
}

function sourceRowCount(
	sqlite: Sqlite,
	table: string,
	excludeSecrets: boolean,
): number {
	if (!sourceTableExists(sqlite, "old", table)) return 0;
	const filter = excludeSecrets ? appSettingsFilter("old") : "";
	const row = sqlite
		.prepare(`SELECT count(*) AS c FROM old.${quoteIdent(table)}${filter}`)
		.get() as { c: number };
	return row.c;
}

function skippedSecretKeys(sqlite: Sqlite): string[] {
	if (!sourceTableExists(sqlite, "old", "app_settings")) return [];
	const list = SECRET_SETTINGS_KEYS.map((k) => `'${k}'`).join(", ");
	return (
		sqlite
			.prepare(
				`SELECT key FROM old.app_settings WHERE key IN (${list}) ORDER BY key`,
			)
			.all() as { key: string }[]
	).map((row) => row.key);
}

function targetHasRows(sqlite: Sqlite, tables: string[]): boolean {
	for (const table of tables) {
		const row = sqlite
			.prepare(
				`SELECT EXISTS(SELECT 1 FROM main.${quoteIdent(table)} LIMIT 1) AS e`,
			)
			.get() as { e: number };
		if (row.e !== 0) return true;
	}
	return false;
}

function integerSum(
	sqlite: Sqlite,
	schema: string,
	table: string,
	column: string,
	excludeSecrets: boolean,
): number {
	const filter =
		excludeSecrets && table === "app_settings" ? appSettingsFilter(schema) : "";
	const row = sqlite
		.prepare(
			`SELECT COALESCE(SUM(${quoteIdent(column)}), 0) AS s FROM ${quoteIdent(schema)}.${quoteIdent(table)}${filter}`,
		)
		.get() as { s: number };
	return Number(row.s ?? 0);
}

export type ImportTableCount = { table: string; rows: number };
export type ImportPlan = {
	tables: ImportTableCount[];
	target_non_empty: boolean;
	skipped_secret_keys: string[];
};
export type ImportResult = {
	tables: ImportTableCount[];
	skipped_secret_keys: string[];
};

function attach(sqlite: Sqlite, copy: string, keyed: boolean): void {
	sqlite.prepare("ATTACH DATABASE ? AS old").run(copy);
	if (keyed) {
		const row = sqlite
			.prepare(`SELECT count(*) AS c FROM old.${BACKUP_META_TABLE}`)
			.get() as { c: number } | undefined;
		if (!row || row.c < 1) throw new Error(WRONG_PASSPHRASE);
	}
}

export function dbImportPlan(
	sqlite: Sqlite,
	sourcePath: string,
	keyed = false,
	passphrase?: string,
): ImportPlan {
	const { root, copy } = tempCopy(sourcePath);
	try {
		const tables = targetUserTables(sqlite);
		if (keyed) verifyPassphrase(copy, passphrase ?? "");
		attach(sqlite, copy, keyed);
		try {
			checkSourceMigrations(sqlite);
			const result: ImportTableCount[] = [];
			for (const table of tables) {
				const sourceColumns = tableColumns(sqlite, "old", table);
				if (sourceColumns.length === 0) continue;
				result.push({
					table,
					rows: sourceRowCount(sqlite, table, table === "app_settings"),
				});
			}
			return {
				tables: result,
				target_non_empty: targetHasRows(sqlite, tables),
				skipped_secret_keys: skippedSecretKeys(sqlite),
			};
		} finally {
			detach(sqlite);
		}
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

function detach(sqlite: Sqlite): void {
	try {
		sqlite.prepare("DETACH DATABASE old").run();
	} catch {}
}

function verifyPassphrase(copy: string, passphrase: string): void {
	const probe = new Database(copy, { readonly: true });
	try {
		if (!probe.prepare(`SELECT count(*) AS c FROM ${BACKUP_META_TABLE}`).get())
			throw new Error(WRONG_PASSPHRASE);
		const row = probe
			.prepare(
				`SELECT value FROM ${BACKUP_META_TABLE} WHERE key = 'passphrase_check'`,
			)
			.get() as { value: string } | undefined;
		if (!row || row.value !== sha256(`${passphrase}pf-dev-backup`))
			throw new Error(WRONG_PASSPHRASE);
	} finally {
		probe.close();
	}
}

export function dbImport(
	sqlite: Sqlite,
	sourcePath: string,
	replace: boolean,
	keyed = false,
	passphrase?: string,
): ImportResult {
	const { root, copy } = tempCopy(sourcePath);
	try {
		const tables = targetUserTables(sqlite);
		if (keyed) verifyPassphrase(copy, passphrase ?? "");
		attach(sqlite, copy, keyed);
		try {
			checkSourceMigrations(sqlite);
			const skipped = skippedSecretKeys(sqlite);
			if (!replace && targetHasRows(sqlite, tables))
				throw new Error(
					"target database is not empty; use replace to import anyway",
				);
			const run = sqlite.transaction(() => {
				sqlite.prepare("PRAGMA defer_foreign_keys = ON").run();
				if (replace) {
					sqlite.prepare(DROP_INCOME_TRIGGER).run();
					for (const table of tables)
						sqlite.prepare(`DELETE FROM main.${quoteIdent(table)}`).run();
					sqlite.prepare(INCOME_TRIGGER).run();
				}
				const result: ImportTableCount[] = [];
				for (const table of tables) {
					const targetColumns = tableColumns(sqlite, "main", table);
					const sourceColumns = tableColumns(sqlite, "old", table);
					const sourceSet = new Set(sourceColumns.map((c) => c.name));
					const columns = targetColumns
						.map((c) => c.name)
						.filter((name) => sourceSet.has(name));
					if (columns.length === 0) continue;
					const columnList = columns.map(quoteIdent).join(", ");
					if (sourceTableExists(sqlite, "old", table)) {
						if (table === "app_settings") {
							const keyCol = columns.includes("key") ? quoteIdent("key") : null;
							if (!keyCol) throw new Error("app_settings has no key column");
							const list = SECRET_SETTINGS_KEYS.map((k) => `'${k}'`).join(", ");
							sqlite
								.prepare(
									`INSERT INTO main.${quoteIdent(table)} (${columnList}) SELECT ${columnList} FROM old.${quoteIdent(table)} WHERE old.app_settings.${keyCol} NOT IN (${list})`,
								)
								.run();
						} else {
							sqlite
								.prepare(
									`INSERT INTO main.${quoteIdent(table)} (${columnList}) SELECT ${columnList} FROM old.${quoteIdent(table)}`,
								)
								.run();
						}
					}
					const sourceCount = sourceRowCount(
						sqlite,
						table,
						table === "app_settings",
					);
					const targetCount = (
						sqlite
							.prepare(`SELECT count(*) AS c FROM main.${quoteIdent(table)}`)
							.get() as { c: number }
					).c;
					if (sourceCount !== targetCount)
						throw new Error(
							`row count mismatch in ${table}: source ${sourceCount}, target ${targetCount}`,
						);
					for (const column of columns.filter((name) =>
						targetColumns.some(
							(c) => c.name === name && integerAffinity(c.sqlType),
						),
					)) {
						const sourceSum = integerSum(
							sqlite,
							"old",
							table,
							column,
							table === "app_settings",
						);
						const targetSum = integerSum(sqlite, "main", table, column, false);
						if (sourceSum !== targetSum)
							throw new Error(
								`integer sum mismatch in ${table}.${column}: source ${sourceSum}, target ${targetSum}`,
							);
					}
					result.push({ table, rows: sourceCount });
				}
				const fkRows = sqlite
					.prepare("PRAGMA foreign_key_check")
					.all() as unknown[];
				if (fkRows.length > 0)
					throw new Error("foreign_key_check returned rows");
				const integrityRows = sqlite
					.prepare("PRAGMA integrity_check")
					.all() as Record<string, string>[];
				const ok = integrityRows[0] ? Object.values(integrityRows[0])[0] : "ok";
				if (ok !== "ok") throw new Error(`integrity_check not ok: ${ok}`);
				return result;
			});
			const result = run();
			return { tables: result, skipped_secret_keys: skipped };
		} finally {
			detach(sqlite);
		}
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

export async function dbBackup(
	sqlite: Sqlite,
	destPath: string,
	passphrase: string,
	sourceDbPath: string,
): Promise<void> {
	if (passphrase.length < MIN_PASSPHRASE_LENGTH)
		throw new Error(
			`passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters`,
		);
	if (path.resolve(destPath) === path.resolve(sourceDbPath))
		throw new Error("backup destination must not be the live database file");
	fs.mkdirSync(path.dirname(destPath), { recursive: true });
	const temp = `${destPath}.tmp-${Date.now()}`;
	fs.rmSync(temp, { force: true });
	try {
		await sqlite.backup(temp);
		const out = new Database(temp);
		try {
			out
				.prepare(
					`CREATE TABLE ${BACKUP_META_TABLE} (key TEXT PRIMARY KEY, value TEXT)`,
				)
				.run();
			out
				.prepare(
					`INSERT INTO ${BACKUP_META_TABLE} (key, value) VALUES ('format', 'pfbackup-dev')`,
				)
				.run();
			out
				.prepare(
					`INSERT INTO ${BACKUP_META_TABLE} (key, value) VALUES ('passphrase_check', ?)`,
				)
				.run(sha256(`${passphrase}pf-dev-backup`));
		} finally {
			out.close();
		}
		if (fs.existsSync(destPath)) fs.rmSync(destPath, { force: true });
		fs.renameSync(temp, destPath);
	} catch {
		fs.rmSync(temp, { force: true });
		throw new Error("failed to write backup");
	}
}

export function dbEraseAll(sqlite: Sqlite, confirm: string): void {
	if (confirm !== "ERASE")
		throw new Error("erase requires typed confirmation ERASE");
	const tables = targetUserTables(sqlite);
	const run = sqlite.transaction(() => {
		sqlite.prepare("PRAGMA defer_foreign_keys = ON").run();
		sqlite.prepare(DROP_INCOME_TRIGGER).run();
		for (const table of tables)
			sqlite.prepare(`DELETE FROM main.${quoteIdent(table)}`).run();
		sqlite.prepare(INCOME_TRIGGER).run();
		if (sourceTableExists(sqlite, "main", "sqlite_sequence"))
			sqlite.prepare("DELETE FROM sqlite_sequence").run();
	});
	run();
}
