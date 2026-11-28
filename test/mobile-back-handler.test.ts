import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMobileBackHandler } from "../tauri/src/hooks/use-mobile-back-handler";
import { clearBackStack } from "../tauri/src/lib/back-stack";

describe("createMobileBackHandler", () => {
	beforeEach(() => {
		clearBackStack();
	});

	it("closes the top-most sheet first", () => {
		const closed: string[] = [];
		const handler = createMobileBackHandler({
			getPathname: () => "/budget",
			navigateBack: vi.fn(),
			exitApp: vi.fn(),
			pushSentinel: vi.fn(),
			backHistory: vi.fn(),
		});
		handler.register("more", () => closed.push("more"));
		handler.register("quick-add", () => closed.push("quick-add"));

		expect(handler.handlePopState()).toBe("closed");
		expect(closed).toEqual(["quick-add"]);
		expect(handler.handlePopState()).toBe("closed");
		expect(closed).toEqual(["quick-add", "more"]);
	});

	it("navigates back when no sheet is open and not on root", () => {
		const navigateBack = vi.fn();
		const handler = createMobileBackHandler({
			getPathname: () => "/budget",
			navigateBack,
			exitApp: vi.fn(),
			pushSentinel: vi.fn(),
			backHistory: vi.fn(),
		});

		expect(handler.handleTauriBack()).toBe("navigated");
		expect(navigateBack).toHaveBeenCalledOnce();
	});

	it("lets the app exit on the root route when no sheet is open", () => {
		const exitApp = vi.fn();
		const handler = createMobileBackHandler({
			getPathname: () => "/",
			navigateBack: vi.fn(),
			exitApp,
			pushSentinel: vi.fn(),
			backHistory: vi.fn(),
		});

		expect(handler.handleTauriBack()).toBe("exit");
		expect(exitApp).toHaveBeenCalledOnce();
	});

	it("ignores popstate caused by ui close", () => {
		const closed: string[] = [];
		let ignore = 0;
		const handler = createMobileBackHandler({
			getPathname: () => "/budget",
			navigateBack: vi.fn(),
			exitApp: vi.fn(),
			pushSentinel: vi.fn(),
			backHistory: () => {
				ignore += 1;
			},
		});
		const unregister = handler.register("quick-add", () =>
			closed.push("quick-add"),
		);
		unregister();
		expect(ignore).toBe(1);
		expect(handler.handlePopState()).toBe("ignored");
		expect(closed).toEqual([]);
	});
});
