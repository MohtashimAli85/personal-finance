import { describe, expect, it } from "vitest";
import { isAmountMissing } from "@/components/transactions/use-amount-required";

describe("isAmountMissing", () => {
	it("treats zero, blank and negative amounts as missing", () => {
		expect(isAmountMissing(0)).toBe(true);
		expect(isAmountMissing(-5)).toBe(true);
		expect(isAmountMissing(Number.NaN)).toBe(true);
	});

	it("accepts any positive amount", () => {
		expect(isAmountMissing(0.01)).toBe(false);
		expect(isAmountMissing(250)).toBe(false);
	});
});
