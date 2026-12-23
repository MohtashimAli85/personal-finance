import { afterEach, describe, expect, it, vi } from "vitest";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8)";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("bankSource", () => {
	it("is sms on Android when VITE_SMS_IMPORT is 1", async () => {
		vi.stubGlobal("navigator", { userAgent: ANDROID });
		vi.stubEnv("VITE_SMS_IMPORT", "1");
		const { bankSource } = await import("@/tauri/src/lib/platform");
		expect(bankSource()).toBe("sms");
	});

	it("is share on Android when VITE_SMS_IMPORT is not 1", async () => {
		vi.stubGlobal("navigator", { userAgent: ANDROID });
		vi.stubEnv("VITE_SMS_IMPORT", "0");
		const { bankSource } = await import("@/tauri/src/lib/platform");
		expect(bankSource()).toBe("share");
	});

	it("is share on Android when VITE_SMS_IMPORT is unset", async () => {
		vi.stubGlobal("navigator", { userAgent: ANDROID });
		vi.unstubAllEnvs();
		const { bankSource } = await import("@/tauri/src/lib/platform");
		expect(bankSource()).toBe("share");
	});

	it("is gmail off Android even when VITE_SMS_IMPORT is 1", async () => {
		vi.stubGlobal("navigator", { userAgent: DESKTOP });
		vi.stubEnv("VITE_SMS_IMPORT", "1");
		const { bankSource } = await import("@/tauri/src/lib/platform");
		expect(bankSource()).toBe("gmail");
	});
});
