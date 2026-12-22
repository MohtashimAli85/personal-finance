import {
	Car,
	Clapperboard,
	Dumbbell,
	Fuel,
	Landmark,
	Plug,
	ShoppingBag,
	ShoppingBasket,
	Sparkles,
	Stethoscope,
	Zap,
} from "lucide-react";
import { describe, expect, it } from "vitest";
import {
	categoryMark,
	categoryVisual,
	groupTone,
	type NoteTone,
} from "@/lib/category-visual";

const iconFor = (name: string) => categoryMark(name).icon;

describe("categoryMark", () => {
	it.each([
		["Groceries", ShoppingBasket],
		["Ration", ShoppingBasket],
		["sabzi mandi", ShoppingBasket],
		["Petrol", Fuel],
		["Careem", Car],
		["Electricity", Zap],
		["K-Electric", Zap],
		["Bijli bill", Zap],
		["Bank charges", Landmark],
		["Bank fee", Landmark],
		["Fee", Landmark],
		["Utilities", Plug],
		["Utility bills", Plug],
		["Shopping", ShoppingBag],
		["Clothes", ShoppingBag],
		["Entertainment", Clapperboard],
		["Movies", Clapperboard],
		["Health", Stethoscope],
		["Medical", Stethoscope],
		["Gym", Dumbbell],
		["Maid", Sparkles],
		["Household help", Sparkles],
	])("maps %s to an icon", (name, expected) => {
		expect(iconFor(name)).toBe(expected);
	});

	it("does not treat coffee as a fee", () => {
		expect(iconFor("Coffee")).not.toBe(Landmark);
		expect(iconFor("Coffee")).toBeDefined();
	});

	it("matches plural fees to education, not bank charges", () => {
		expect(iconFor("School fees")).not.toBe(Landmark);
		expect(iconFor("Fees")).not.toBe(Landmark);
		expect(iconFor("Bank fees")).toBe(Landmark);
	});

	it("matches whole words only", () => {
		expect(iconFor("Gasoline")).toBeUndefined();
		expect(iconFor("Downloads")).toBeUndefined();
		expect(iconFor("Gas bill")).toBeDefined();
	});

	it("falls back to the first letter", () => {
		expect(categoryMark("Pocket money")).toEqual({
			icon: undefined,
			letter: "P",
		});
		expect(categoryMark("  zebra").letter).toBe("Z");
		expect(categoryMark("").letter).toBe("?");
	});

	it("is case-insensitive", () => {
		expect(iconFor("GROCERIES")).toBe(iconFor("groceries"));
	});
});

describe("groupTone", () => {
	it("gives starter groups their fixed colours", () => {
		expect(groupTone({ id: "a", name: "Everyday" })).toBe("orange");
		expect(groupTone({ id: "b", name: "Bills" })).toBe("blue");
		expect(groupTone({ id: "c", name: "Family" })).toBe("purple");
		expect(groupTone({ id: "d", name: "Savings" })).toBe("mustard");
	});

	it("gives income teal", () => {
		expect(groupTone({ id: "e", name: "Income", is_income: true })).toBe(
			"teal",
		);
	});

	it("keeps a custom group colour stable for the same id", () => {
		const first = groupTone({ id: "group-42", name: "Pocket" });
		const again = groupTone({ id: "group-42", name: "Pocket" });
		expect(again).toBe(first);
		expect(["green", "blue", "purple", "orange", "mustard"]).toContain(first);
	});

	it("does not change when the group list is reordered", () => {
		const groups = [
			{ id: "g1", name: "Hobbies" },
			{ id: "g2", name: "Travel fund" },
			{ id: "g3", name: "Gym" },
		];
		const before = groups.map((g) => groupTone(g) as NoteTone);
		const after = [...groups]
			.reverse()
			.map((g) => groupTone(g))
			.reverse();
		expect(after).toEqual(before);
	});
});

describe("categoryVisual", () => {
	const groups: GroupedCategory[] = [
		{
			id: "g-bills",
			name: "Bills",
			categories: [{ id: "c-power", name: "Electricity", group_id: "g-bills" }],
		},
		{
			id: "g-income",
			name: "Income",
			is_income: true,
			categories: [{ id: "c-salary", name: "Salary", group_id: "g-income" }],
		},
	];

	it("resolves the name and group tone of a category", () => {
		expect(categoryVisual(groups, "c-power")).toEqual({
			name: "Electricity",
			tone: "blue",
		});
		expect(categoryVisual(groups, "c-salary")).toEqual({
			name: "Salary",
			tone: "teal",
		});
	});

	it("returns undefined for unknown or missing ids", () => {
		expect(categoryVisual(groups, "nope")).toBeUndefined();
		expect(categoryVisual(groups, null)).toBeUndefined();
		expect(categoryVisual(groups)).toBeUndefined();
	});
});
