// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useKeyboardOpen } from "../tauri/src/hooks/use-keyboard-open";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function renderProbe(initialPath = "/budget") {
	const container = document.createElement("div");
	document.body.append(container);
	const root = createRoot(container);
	let value = false;
	let navigateTo = (_path: string) => {};

	function Probe() {
		value = useKeyboardOpen();
		const navigate = useNavigate();
		navigateTo = (path: string) => navigate(path);
		return null;
	}

	act(() => {
		root.render(
			createElement(
				MemoryRouter,
				{ initialEntries: [initialPath] },
				createElement(
					Routes,
					null,
					createElement(Route, { path: "*", element: createElement(Probe) }),
				),
			),
		);
	});

	return {
		get value() {
			return value;
		},
		navigate(path: string) {
			act(() => navigateTo(path));
		},
		unmount() {
			act(() => root.unmount());
			container.remove();
		},
	};
}

describe("useKeyboardOpen", () => {
	const originalInnerHeight = window.innerHeight;
	const originalVisualViewport = window.visualViewport;

	beforeEach(() => {
		Object.defineProperty(window, "innerHeight", {
			value: 844,
			configurable: true,
			writable: true,
		});
		Object.defineProperty(window, "visualViewport", {
			value: {
				height: 844,
				addEventListener: () => {},
				removeEventListener: () => {},
			},
			configurable: true,
			writable: true,
		});
	});

	afterEach(() => {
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
		document.body.innerHTML = "";
	});

	it("is closed when visual viewport matches layout viewport", () => {
		const hook = renderProbe();
		expect(hook.value).toBe(false);
		hook.unmount();
	});

	it("opens from visual viewport shrinking and closes when restored", () => {
		const listeners: Record<string, Array<() => void>> = {};
		Object.defineProperty(window, "visualViewport", {
			value: {
				height: 844,
				addEventListener: (name: string, cb: () => void) => {
					listeners[name] = [...(listeners[name] ?? []), cb];
				},
				removeEventListener: () => {},
			},
			configurable: true,
			writable: true,
		});
		const hook = renderProbe();
		act(() => {
			(window.visualViewport as { height: number }).height = 500;
			for (const cb of listeners.resize ?? []) cb();
		});
		expect(hook.value).toBe(true);
		act(() => {
			(window.visualViewport as { height: number }).height = 844;
			for (const cb of listeners.resize ?? []) cb();
		});
		expect(hook.value).toBe(false);
		hook.unmount();
	});

	it("rechecks on input blur and route change", async () => {
		const listeners: Record<string, Array<() => void>> = {};
		Object.defineProperty(window, "visualViewport", {
			value: {
				height: 500,
				addEventListener: (name: string, cb: () => void) => {
					listeners[name] = [...(listeners[name] ?? []), cb];
				},
				removeEventListener: () => {},
			},
			configurable: true,
			writable: true,
		});
		const hook = renderProbe("/budget");
		expect(hook.value).toBe(true);

		act(() => {
			(window.visualViewport as { height: number }).height = 844;
			const input = document.createElement("input");
			document.body.append(input);
			input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
		});
		await act(async () => {
			await new Promise((r) => setTimeout(r, 60));
		});
		expect(hook.value).toBe(false);

		act(() => {
			(window.visualViewport as { height: number }).height = 500;
			for (const cb of listeners.resize ?? []) cb();
		});
		expect(hook.value).toBe(true);
		hook.navigate("/transactions");
		expect(hook.value).toBe(true);
		act(() => {
			(window.visualViewport as { height: number }).height = 844;
		});
		hook.navigate("/settings");
		expect(hook.value).toBe(false);
		hook.unmount();
	});
});
