import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cachedPage, clearPageCache } from "../tauri/src/lib/page-cache";

const morning = new Date(2026, 0, 10, 9, 0, 0);

describe("cachedPage", () => {
	beforeEach(() => {
		clearPageCache();
		vi.useFakeTimers();
		vi.setSystemTime(morning);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("does not call load again for a page already loaded", async () => {
		const load = vi.fn(async () => "data");

		expect(await cachedPage("/budget", load)).toBe("data");
		expect(await cachedPage("/budget", load)).toBe("data");

		expect(load).toHaveBeenCalledOnce();
	});

	it("reloads after clearPageCache", async () => {
		const load = vi.fn(async () => "data");
		await cachedPage("/budget", load);

		clearPageCache();
		await cachedPage("/budget", load);

		expect(load).toHaveBeenCalledTimes(2);
	});

	it("does not store a load that overlaps a clear", async () => {
		let resolveLoad: (value: string) => void = () => {};
		const load = vi.fn(
			() =>
				new Promise<string>((resolve) => {
					resolveLoad = resolve;
				}),
		);
		const pending = cachedPage("/budget", load);

		clearPageCache();
		resolveLoad("stale");
		expect(await pending).toBe("stale");
		const fresh = vi.fn(async () => "fresh");

		expect(await cachedPage("/budget", fresh)).toBe("fresh");
		expect(fresh).toHaveBeenCalledOnce();
	});

	it("reloads when the local day changes", async () => {
		const load = vi.fn(async () => "data");
		await cachedPage("/", load);

		vi.setSystemTime(new Date(2026, 0, 11, 9, 0, 0));
		await cachedPage("/", load);

		expect(load).toHaveBeenCalledTimes(2);
	});

	it("keeps a different search as a separate entry", async () => {
		const load = vi.fn(async (value: string) => value);

		await cachedPage("/transactions?sort=date", () => load("date"));
		await cachedPage("/transactions?sort=amount", () => load("amount"));
		await cachedPage("/transactions?sort=date", () => load("date"));

		expect(load).toHaveBeenCalledTimes(2);
	});

	it("does not store a rejected load", async () => {
		const load = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error("locked"))
			.mockResolvedValueOnce("data");

		await expect(cachedPage("/goals", load)).rejects.toThrow("locked");
		expect(await cachedPage("/goals", load)).toBe("data");
		expect(load).toHaveBeenCalledTimes(2);
	});

	it("caches a null result", async () => {
		const load = vi.fn(async () => null);

		expect(await cachedPage("/transactions/gone", load)).toBeNull();
		expect(await cachedPage("/transactions/gone", load)).toBeNull();

		expect(load).toHaveBeenCalledOnce();
	});

	it("keeps at most 20 entries and drops the oldest", async () => {
		const loads = Array.from({ length: 21 }, (_, index) =>
			vi.fn(async () => index),
		);
		for (const [index, load] of loads.entries()) {
			await cachedPage(`/transactions?page=${index}`, load);
		}

		await cachedPage("/transactions?page=20", loads[20]);
		await cachedPage("/transactions?page=0", loads[0]);

		expect(loads[20]).toHaveBeenCalledOnce();
		expect(loads[0]).toHaveBeenCalledTimes(2);
	});
});
