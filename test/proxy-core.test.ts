import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProxyDriver } from "@/lib/db/proxy-core";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let sqlite: Database.Database;

afterEach(() => {
	sqlite?.close();
	vi.restoreAllMocks();
});

function setup() {
	sqlite = new Database(":memory:");
	vi.spyOn(console, "warn").mockImplementation(() => {});
	return createProxyDriver(sqlite, { txTimeoutMs: 50 });
}

describe("createProxyDriver transaction timeout", () => {
	it("rolls back an abandoned transaction so other queries do not hang", async () => {
		const driver = setup();
		const txId = await driver.begin();
		await driver.execute("SELECT 1 AS one", [], "all", txId);
		await sleep(100);

		const result = await driver.execute("SELECT 1 AS one", [], "all");

		expect(result.rows).toEqual([[1]]);
		expect(driver.isIdle()).toBe(true);
		expect(console.warn).toHaveBeenCalledWith(
			expect.stringContaining(
				"rolled back transaction 1 after 50ms without activity; first: SELECT 1 AS one; last: SELECT 1 AS one",
			),
		);
	});

	it("rejects commit with a stale transaction id after it was rolled back", async () => {
		const driver = setup();
		const txId = await driver.begin();
		await sleep(100);

		expect(() => driver.commit(txId)).toThrow(`unknown transaction ${txId}`);
	});

	it("keeps a transaction alive while it has activity", async () => {
		const driver = setup();
		const txId = await driver.begin();
		for (let i = 0; i < 6; i++) {
			await sleep(20);
			await driver.execute("SELECT 1", [], "all", txId);
		}

		expect(driver.isIdle()).toBe(false);
		driver.commit(txId);
		expect(driver.isIdle()).toBe(true);
	});
});
