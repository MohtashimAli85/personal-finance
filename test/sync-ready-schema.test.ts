import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db-test-utils";

const integerTables = [
	"accounts",
	"bank_sender_configs",
	"budget_months",
	"categories",
	"category_group",
	"chat_messages",
	"gmail_messages",
	"goals",
	"monthly_budgets",
	"rejected_bank_imports",
	"transactions",
] as const;

const textUpdatedAtTables = [
	"app_settings",
	"chats",
	"gmail_sync_state",
] as const;

const allTables = [...integerTables, ...textUpdatedAtTables] as const;

type Ctx = Awaited<ReturnType<typeof createTestDb>>;

const insertSql: Record<(typeof allTables)[number], string> = {
	accounts: "INSERT INTO accounts (id, name) VALUES ('a', 'Checking')",
	app_settings: "INSERT INTO app_settings (key, value) VALUES ('k', 'v')",
	bank_sender_configs:
		"INSERT INTO bank_sender_configs (id, sender_email, account_name) VALUES ('b', 'b@example.com', 'Checking')",
	budget_months: "INSERT INTO budget_months (month) VALUES ('2026-01')",
	categories:
		"INSERT INTO categories (id, name, group_id) VALUES ('c', 'Food', 'support')",
	category_group:
		"INSERT INTO category_group (id, name, is_income, sort_order, hidden) VALUES ('g', 'Everyday', 0, 1, 0)",
	chat_messages:
		"INSERT INTO chat_messages (id, chat_id, position, role, parts) VALUES ('m', 'support-chat', 1, 'user', '[]')",
	chats: "INSERT INTO chats (id, title) VALUES ('chat', 'Title')",
	gmail_messages: "INSERT INTO gmail_messages (id) VALUES ('gmail')",
	gmail_sync_state: "INSERT INTO gmail_sync_state (id) VALUES ('sync')",
	goals:
		"INSERT INTO goals (id, name, target_amount, category_id) VALUES ('goal', 'Save', 1000, 'c')",
	monthly_budgets:
		"INSERT INTO monthly_budgets (category_id, month, amount) VALUES ('c', '2026-01', 0)",
	rejected_bank_imports:
		"INSERT INTO rejected_bank_imports (external_hash) VALUES ('h')",
	transactions:
		"INSERT INTO transactions (id, date) VALUES ('t', '2026-01-01')",
};

const updateSql: Record<(typeof allTables)[number], string> = {
	accounts: "UPDATE accounts SET name = 'Changed' WHERE id = 'a'",
	app_settings: "UPDATE app_settings SET value = 'changed' WHERE key = 'k'",
	bank_sender_configs:
		"UPDATE bank_sender_configs SET account_name = 'Changed' WHERE id = 'b'",
	budget_months:
		"UPDATE budget_months SET buffered = 1 WHERE month = '2026-01'",
	categories: "UPDATE categories SET name = 'Changed' WHERE id = 'c'",
	category_group: "UPDATE category_group SET name = 'Changed' WHERE id = 'g'",
	chat_messages: "UPDATE chat_messages SET metadata = 'x' WHERE id = 'm'",
	chats: "UPDATE chats SET title = 'Changed' WHERE id = 'chat'",
	gmail_messages:
		"UPDATE gmail_messages SET subject = 'changed' WHERE id = 'gmail'",
	gmail_sync_state:
		"UPDATE gmail_sync_state SET history_id = 'x' WHERE id = 'sync'",
	goals: "UPDATE goals SET notes = 'changed' WHERE id = 'goal'",
	monthly_budgets:
		"UPDATE monthly_budgets SET amount = 1 WHERE category_id = 'c' AND month = '2026-01'",
	rejected_bank_imports:
		"UPDATE rejected_bank_imports SET deleted_at = deleted_at WHERE external_hash = 'h'",
	transactions: "UPDATE transactions SET notes = 'changed' WHERE id = 't'",
};

const explicitUpdateSql: Record<(typeof allTables)[number], string> = {
	accounts: "UPDATE accounts SET updated_at = 12345 WHERE id = 'a'",
	app_settings:
		"UPDATE app_settings SET updated_at = '2020-01-01 00:00:00' WHERE key = 'k'",
	bank_sender_configs:
		"UPDATE bank_sender_configs SET updated_at = 12345 WHERE id = 'b'",
	budget_months:
		"UPDATE budget_months SET updated_at = 12345 WHERE month = '2026-01'",
	categories: "UPDATE categories SET updated_at = 12345 WHERE id = 'c'",
	category_group: "UPDATE category_group SET updated_at = 12345 WHERE id = 'g'",
	chat_messages: "UPDATE chat_messages SET updated_at = 12345 WHERE id = 'm'",
	chats:
		"UPDATE chats SET updated_at = '2020-01-01 00:00:00' WHERE id = 'chat'",
	gmail_messages:
		"UPDATE gmail_messages SET updated_at = 12345 WHERE id = 'gmail'",
	gmail_sync_state:
		"UPDATE gmail_sync_state SET updated_at = '2020-01-01 00:00:00' WHERE id = 'sync'",
	goals: "UPDATE goals SET updated_at = 12345 WHERE id = 'goal'",
	monthly_budgets:
		"UPDATE monthly_budgets SET updated_at = 12345 WHERE category_id = 'c' AND month = '2026-01'",
	rejected_bank_imports:
		"UPDATE rejected_bank_imports SET updated_at = 12345 WHERE external_hash = 'h'",
	transactions: "UPDATE transactions SET updated_at = 12345 WHERE id = 't'",
};

function setupTables(ctx: Ctx) {
	ctx.sqlite.exec(`
		INSERT INTO category_group (id, name, is_income, sort_order, hidden) VALUES ('support', 'Support', 0, 1, 0);
		INSERT INTO categories (id, name, group_id, sort_order, hidden) VALUES ('support-c', 'Support Food', 'support', 1, 0);
		INSERT INTO chats (id, title) VALUES ('support-chat', 'Support');
	`);
}

function insertOne(ctx: Ctx, table: (typeof allTables)[number]) {
	ctx.sqlite.exec(insertSql[table]);
}

function updatedAt(ctx: Ctx, table: (typeof allTables)[number]) {
	return (
		ctx.sqlite
			.prepare(`SELECT updated_at FROM ${table} ORDER BY rowid DESC LIMIT 1`)
			.get() as {
			updated_at: unknown;
		}
	).updated_at;
}

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

let ctx: Ctx;

beforeEach(async () => {
	vi.resetModules();
	ctx = await createTestDb();
	setupTables(ctx);
});

afterEach(() => {
	ctx.cleanup();
});

describe("sync-ready schema", () => {
	it("adds updated_at and deleted_at to every user table", () => {
		for (const table of allTables) {
			const info = ctx.sqlite.prepare(`PRAGMA table_info(${table})`).all() as {
				name: string;
				type: string;
				notnull: number;
			}[];
			const updated = info.find((column) => column.name === "updated_at");
			const deleted = info.find((column) => column.name === "deleted_at");
			expect(deleted?.type.toLowerCase()).toBe("integer");
			expect(deleted?.notnull).toBe(0);
			expect(updated).toBeDefined();
			if (integerTables.includes(table as (typeof integerTables)[number])) {
				expect(updated?.type.toLowerCase()).toBe("integer");
				expect(updated?.notnull).toBe(1);
			} else {
				expect(updated?.type.toLowerCase()).toBe("text");
				expect(updated?.notnull).toBe(0);
			}
		}
	});

	it("sets updated_at on insert and deleted_at defaults to NULL", async () => {
		for (const table of allTables) {
			insertOne(ctx, table);
			await sleep(1);
			if (integerTables.includes(table as (typeof integerTables)[number])) {
				expect(updatedAt(ctx, table)).toEqual(expect.any(Number));
				expect(updatedAt(ctx, table)).toBeGreaterThan(0);
				expect(typeof updatedAt(ctx, table)).toBe("number");
			} else {
				expect(typeof updatedAt(ctx, table)).toBe("string");
			}
			const deleted = (
				ctx.sqlite
					.prepare(
						`SELECT deleted_at FROM ${table} ORDER BY rowid DESC LIMIT 1`,
					)
					.get() as {
					deleted_at: unknown;
				}
			).deleted_at;
			expect(deleted).toBeNull();
		}
	});

	it("moves updated_at forward on update", async () => {
		for (const table of allTables) {
			insertOne(ctx, table);
			const before = updatedAt(ctx, table);
			await sleep(1100);
			ctx.sqlite.exec(updateSql[table]);
			const after = updatedAt(ctx, table);
			expect(after, table).not.toEqual(before);
			if (integerTables.includes(table as (typeof integerTables)[number])) {
				expect(typeof after).toBe("number");
			} else {
				expect(typeof after).toBe("string");
			}
		}
	}, 30000);

	it("keeps an explicitly set updated_at", async () => {
		for (const table of allTables) {
			insertOne(ctx, table);
			ctx.sqlite.exec(explicitUpdateSql[table]);
			expect(updatedAt(ctx, table)).toEqual(
				integerTables.includes(table as (typeof integerTables)[number])
					? 12345
					: "2020-01-01 00:00:00",
			);
		}
	});
});

describe("chat migration safety", () => {
	it("keeps chats and chat_messages when applying 0013 at 0012", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-sync-"));
		const sourceDb = path.join(dir, "migration.sqlite");
		const db = new Database(sourceDb);
		db.exec("PRAGMA foreign_keys = ON");
		const applyMigrations = (folder: string, maxIdx?: number, minIdx = -1) => {
			const journal = JSON.parse(
				fs.readFileSync(path.join(folder, "meta/_journal.json"), "utf8"),
			) as { entries: { tag: string; idx: number }[] };
			const entries = journal.entries.filter(
				(e) => (maxIdx === undefined || e.idx <= maxIdx) && e.idx > minIdx,
			);
			for (const entry of entries) {
				const sql = fs.readFileSync(
					path.join(folder, `${entry.tag}.sql`),
					"utf8",
				);
				for (const statement of sql.split("--> statement-breakpoint")) {
					if (statement.trim()) db.exec(statement);
				}
			}
		};
		const drizzleFolder = path.join(process.cwd(), "drizzle");
		applyMigrations(drizzleFolder, 12);
		db.exec(
			"INSERT INTO chats (id, title, created_at, updated_at) VALUES ('chat', 'Title', '2020-01-01 00:00:00', '2020-01-01 00:00:00')",
		);
		db.exec(
			"INSERT INTO chat_messages (id, chat_id, position, role, parts, created_at) VALUES ('m', 'chat', 1, 'user', '[]', '2020-01-01 00:00:00')",
		);
		applyMigrations(drizzleFolder, undefined, 12);
		expect(
			db.prepare("SELECT count(*) AS count FROM chats").get(),
		).toMatchObject({ count: 1 });
		expect(
			db.prepare("SELECT count(*) AS count FROM chat_messages").get(),
		).toMatchObject({ count: 1 });
		db.close();
		fs.rmSync(dir, { recursive: true, force: true });
	});
});
