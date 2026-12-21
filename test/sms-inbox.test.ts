import { describe, expect, it } from "vitest";
import {
	readSmsInbox,
	requestSmsPermission,
	smsAvailable,
	smsPermission,
} from "@/lib/mail/sms-inbox";

describe("sms inbox on the web build", () => {
	it("is not available", () => {
		expect(smsAvailable()).toBe(false);
	});

	it("reports permission as denied", async () => {
		expect(await smsPermission()).toBe("denied");
		expect(await requestSmsPermission()).toBe("denied");
	});

	it("rejects reading the inbox", async () => {
		await expect(readSmsInbox(0)).rejects.toThrow();
	});
});
