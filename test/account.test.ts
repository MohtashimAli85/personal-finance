import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from "vitest";
import { createTestDb } from "./db-test-utils";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
	testDb = await createTestDb();
	testDb.sqlite.exec(`
		INSERT INTO accounts (id, name, created_at) VALUES
			('first', 'First', '2026-01-01'),
			('recent', 'Recent', '2026-01-02'),
			('closed', 'Closed', '2026-01-03');
		UPDATE accounts SET closed_at = '2026-10-01' WHERE id = 'closed';
		INSERT INTO transactions (id, account_id, date) VALUES
			('t1', 'first', '2026-10-05'),
			('t2', 'recent', '2026-10-05'),
			('t3', 'closed', '2026-10-09');
	`);
});

afterAll(() => testDb.cleanup());

describe("getDefaultAccountId", () => {
	it("picks the open account used most recently", async () => {
		const { getDefaultAccountId } = await import("@/lib/account");
		expect(await getDefaultAccountId()).toBe("recent");
	});

	describe("with starting balances", () => {
		beforeEach(async () => {
			const { STARTING_BALANCE_CATEGORY } = await import(
				"@/lib/starting-balance"
			);
			testDb.sqlite.exec(`
				BEGIN;
				INSERT INTO categories (id, name) VALUES ('starting', '${STARTING_BALANCE_CATEGORY}');
			`);
		});

		afterEach(() => testDb.sqlite.exec("ROLLBACK"));

		it("ignores a newer starting balance on another open account", async () => {
			testDb.sqlite.exec(`
				INSERT INTO accounts (id, name, created_at) VALUES ('opening', 'Opening', '2026-01-04');
				INSERT INTO transactions (id, account_id, date, category_id) VALUES ('sb', 'opening', '2026-10-20', 'starting');
			`);
			const { getDefaultAccountId } = await import("@/lib/account");
			expect(await getDefaultAccountId()).toBe("recent");
		});

		it("falls back to the first open account when only starting balances exist", async () => {
			testDb.sqlite.exec(
				"UPDATE transactions SET category_id = 'starting' WHERE id IN ('t1', 't2');",
			);
			const { getDefaultAccountId } = await import("@/lib/account");
			expect(await getDefaultAccountId()).toBe("first");
		});
	});
});
