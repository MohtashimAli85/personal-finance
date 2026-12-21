import { describe, expect, it } from "vitest";
import { budgetQuickSteps } from "@/components/budget/budget-quick-steps";

describe("budgetQuickSteps", () => {
	it("uses lakh-scale steps for lakh-grouping currencies", () => {
		expect(budgetQuickSteps("PKR").map((s) => s.label)).toEqual([
			"+1,000",
			"+5,000",
		]);
		expect(budgetQuickSteps("INR").map((s) => s.step)).toEqual([1000, 5000]);
	});

	it("uses hundreds for other currencies", () => {
		expect(budgetQuickSteps("USD").map((s) => s.label)).toEqual([
			"+100",
			"+500",
		]);
		expect(budgetQuickSteps(null).map((s) => s.step)).toEqual([1000, 5000]);
	});
});
