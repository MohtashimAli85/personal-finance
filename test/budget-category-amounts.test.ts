import { describe, expect, it } from "vitest";
import {
	overspentBy,
	previewAvailable,
} from "@/components/budget/budget-category-amounts";

describe("previewAvailable", () => {
	it("returns the saved available when the draft is unchanged", () => {
		expect(previewAvailable(-250000, 100000, 100000)).toBe(-250000);
	});

	it("adds the change to the budget to the available balance", () => {
		expect(previewAvailable(-250000, 100000, 350000)).toBe(0);
		expect(previewAvailable(500000, 100000, 50000)).toBe(450000);
	});
});

describe("overspentBy", () => {
	it("is the overspent amount for negative available", () => {
		expect(overspentBy(-250000)).toBe(250000);
	});

	it("is zero when available is zero or positive", () => {
		expect(overspentBy(0)).toBe(0);
		expect(overspentBy(100)).toBe(0);
	});
});
