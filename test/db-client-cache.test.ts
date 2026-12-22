import { invoke } from "@tauri-apps/api/core";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, withTransaction } from "../tauri/src/db/client";
import { cachedPage, clearPageCache } from "../tauri/src/lib/page-cache";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

const load = () => vi.fn(async () => "data");

describe("db client page cache", () => {
	let page: ReturnType<typeof load>;

	beforeEach(async () => {
		clearPageCache();
		invokeMock.mockReset();
		invokeMock.mockImplementation(async (cmd: string) => {
			if (cmd === "db_begin") return 1;
			if (cmd === "db_exec") return { rows: [] };
			return undefined;
		});
		page = load();
		await cachedPage("/budget", page);
	});

	const isCached = async () => {
		const before = page.mock.calls.length;
		await cachedPage("/budget", page);
		return page.mock.calls.length === before;
	};

	it("keeps the cache for a select", async () => {
		await db.all(sql`select * from accounts`);

		expect(await isCached()).toBe(true);
	});

	it("clears the cache for insert, update and delete", async () => {
		for (const statement of [
			sql`insert into accounts (id) values (1)`,
			sql`update accounts set name = 'x'`,
			sql`delete from accounts`,
		]) {
			await cachedPage("/budget", page);
			await db.run(statement);

			expect(await isCached()).toBe(false);
		}
	});

	it("clears the cache when a write fails", async () => {
		invokeMock.mockRejectedValueOnce(new Error("locked"));

		await expect(db.run(sql`delete from accounts`)).rejects.toThrow();

		expect(await isCached()).toBe(false);
	});

	it("clears the cache after a transaction with a write commits", async () => {
		await withTransaction(async (tx) => {
			await tx.run(sql`insert into accounts (id) values (1)`);
			await cachedPage("/budget", page);
		});

		expect(await isCached()).toBe(false);
	});

	it("clears the cache after a transaction with a write rolls back", async () => {
		await expect(
			withTransaction(async (tx) => {
				await tx.run(sql`insert into accounts (id) values (1)`);
				await cachedPage("/budget", page);
				throw new Error("cancelled");
			}),
		).rejects.toThrow("cancelled");

		expect(await isCached()).toBe(false);
	});

	it("keeps the cache for a read-only transaction", async () => {
		await withTransaction(async (tx) => {
			await tx.all(sql`select * from accounts`);
		});

		expect(await isCached()).toBe(true);
	});
});
