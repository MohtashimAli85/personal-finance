import { describe, expect, it } from "vitest";
import { caretAfter, displayText } from "@/hooks/use-expression-input";
import { setMoneyLocale } from "@/lib/money";

describe("caretAfter", () => {
	it("places the caret after the same number of non-comma characters", () => {
		expect(caretAfter("1,00,000", 0)).toBe(0);
		expect(caretAfter("1,00,000", 1)).toBe(1);
		expect(caretAfter("1,00,000", 3)).toBe(4);
		expect(caretAfter("1,00,000", 6)).toBe(8);
		expect(caretAfter("1,00,000", 99)).toBe(8);
	});
});

describe("displayText", () => {
	it("groups plain numbers in both focused and unfocused states", () => {
		setMoneyLocale("en-IN");
		expect(displayText("100000", true)).toBe("1,00,000");
		expect(displayText("100000", false)).toBe("1,00,000");
		expect(displayText("", true)).toBe("");
		setMoneyLocale("en-US");
	});

	it("shows expressions raw", () => {
		expect(displayText("100000+5", true)).toBe("100000+5");
		expect(displayText("100000+5", false)).toBe("100000+5");
	});
});
