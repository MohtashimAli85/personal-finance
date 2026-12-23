// @vitest-environment jsdom
import type { MouseEvent } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { keepFocus } from "../lib/keep-focus";

const originalMatchMedia = window.matchMedia;
const originalInnerHeight = window.innerHeight;
const originalVisualViewport = window.visualViewport;

function stubPointer(coarse: boolean) {
	Object.defineProperty(window, "matchMedia", {
		value: (query: string) => ({
			matches: coarse && query === "(pointer: coarse)",
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
		}),
		configurable: true,
		writable: true,
	});
}

function stubKeyboard(open: boolean) {
	Object.defineProperty(window, "innerHeight", {
		value: 844,
		configurable: true,
		writable: true,
	});
	Object.defineProperty(window, "visualViewport", {
		value: { height: open ? 500 : 844 },
		configurable: true,
		writable: true,
	});
}

function pressMouseDown() {
	let prevented = false;
	const event = {
		preventDefault: () => {
			prevented = true;
		},
	} as unknown as MouseEvent;
	keepFocus(event);
	return prevented;
}

describe("keepFocus", () => {
	beforeEach(() => {
		stubKeyboard(false);
	});

	afterEach(() => {
		Object.defineProperty(window, "matchMedia", {
			value: originalMatchMedia,
			configurable: true,
			writable: true,
		});
		Object.defineProperty(window, "innerHeight", {
			value: originalInnerHeight,
			configurable: true,
			writable: true,
		});
		Object.defineProperty(window, "visualViewport", {
			value: originalVisualViewport,
			configurable: true,
			writable: true,
		});
	});

	it("lets touch taps move focus when the keyboard is closed", () => {
		stubPointer(true);
		stubKeyboard(false);
		expect(pressMouseDown()).toBe(false);
	});

	it("prevents default on touch when the keyboard is open", () => {
		stubPointer(true);
		stubKeyboard(true);
		expect(pressMouseDown()).toBe(true);
	});

	it("prevents default with a mouse", () => {
		stubPointer(false);
		stubKeyboard(false);
		expect(pressMouseDown()).toBe(true);
	});
});
