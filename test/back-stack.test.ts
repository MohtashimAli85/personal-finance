// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	clearBackStack,
	hasBackEntries,
	registerBackClose,
	setBackSentinelMode,
} from "../tauri/src/lib/back-stack";

describe("registerBackClose", () => {
	beforeEach(() => {
		clearBackStack();
		setBackSentinelMode(true);
		window.history.replaceState(null, "", "/budget");
	});

	afterEach(() => {
		vi.restoreAllMocks();
		setBackSentinelMode(false);
		clearBackStack();
	});

	it("goes back to drop its own sentinel on a normal close", () => {
		const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
		const unregister = registerBackClose("sheet", () => {});

		unregister();

		expect(back).toHaveBeenCalledOnce();
		expect(hasBackEntries()).toBe(false);
	});

	it("does not go back when a navigation replaced the current entry", () => {
		const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
		const unregister = registerBackClose("sheet", () => {});
		window.history.pushState({ usr: null, key: "next" }, "", "/transactions");

		unregister();

		expect(back).not.toHaveBeenCalled();
		expect(hasBackEntries()).toBe(false);
	});

	it("does not go back when another sheet opened on top", () => {
		const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
		const unregister = registerBackClose("first", () => {});
		registerBackClose("second", () => {});

		unregister();

		expect(back).not.toHaveBeenCalled();
	});

	it("never goes back when sentinel mode is off", () => {
		setBackSentinelMode(false);
		const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
		const unregister = registerBackClose("sheet", () => {});

		unregister();

		expect(back).not.toHaveBeenCalled();
	});
});
