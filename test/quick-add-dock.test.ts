import { describe, expect, it, vi } from "vitest";
import { quickAddDock, useQuickAddDock } from "@/tauri/src/lib/quick-add-dock";

vi.mock("react", () => ({
	useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}));

describe("quick add dock", () => {
	it("keeps an unread shared message when the dock closes", () => {
		quickAddDock.receiveShared("Rs. 500 sent to ALI KHAN");
		quickAddDock.openSharedMessage();
		quickAddDock.setOpen(false);
		expect(useQuickAddDock()).toEqual({
			open: false,
			bankMessage: false,
			sharedText: "Rs. 500 sent to ALI KHAN",
		});
		quickAddDock.openTyped();
		expect(useQuickAddDock().bankMessage).toBe(true);
	});

	it("opens in typed mode once the message is read", () => {
		quickAddDock.consumeShared();
		quickAddDock.setOpen(false);
		quickAddDock.openTyped();
		expect(useQuickAddDock()).toEqual({
			open: true,
			bankMessage: false,
			sharedText: null,
		});
	});
});
