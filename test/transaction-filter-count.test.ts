import { describe, expect, it } from "vitest";
import { transactionFilterCount } from "@/lib/transaction-filter-count";

describe("transactionFilterCount", () => {
	it("counts active filter params", () => {
		expect(transactionFilterCount({})).toBe(0);
		expect(
			transactionFilterCount({
				search: "coffee",
				categoryId: "cat-1",
				from: "2026-01-01",
				to: "2026-02-01",
			}),
		).toBe(4);
	});

	it("ignores empty and unrelated params", () => {
		expect(
			transactionFilterCount({
				search: "",
				categoryId: undefined,
				sort: "date",
				limit: "50",
				accountId: "acct-1",
			}),
		).toBe(0);
	});
});
