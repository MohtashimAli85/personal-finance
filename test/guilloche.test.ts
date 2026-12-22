import { describe, expect, it } from "vitest";
import { guillocheArt } from "@/lib/guilloche";

describe("guillocheArt", () => {
	const art = guillocheArt();
	const all = [...art.rosettes, ...art.waves];

	it("stays small enough for the DOM", () => {
		expect(all.length).toBeGreaterThan(0);
		expect(all.length).toBeLessThan(20);
	});

	it("builds finite SVG move-and-line paths", () => {
		for (const path of all) {
			expect(path.startsWith("M")).toBe(true);
			expect(path).not.toMatch(/NaN|Infinity/);
		}
	});

	it("is deterministic", () => {
		expect(guillocheArt()).toEqual(art);
	});
});
