import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let suggestions: typeof import("@/lib/mail/sender-suggestions");

beforeAll(async () => {
	ctx = await createTestDb();
	suggestions = await import("@/lib/mail/sender-suggestions");
});

afterAll(() => ctx.cleanup());

const hbl = { name: "HBL Alerts", address: "Alerts@HBL.com" };
const meezan = { name: null, address: "noreply@meezanbank.com" };
const shop = { name: "Daraz", address: "orders@daraz.pk" };

describe("rankSenderSuggestions", () => {
	it("groups by address and puts the busiest sender first", () => {
		expect(
			suggestions.rankSenderSuggestions(
				[shop, hbl, meezan, hbl, meezan, hbl],
				new Set(),
			),
		).toEqual([
			{ email: "alerts@hbl.com", accountName: "HBL", count: 3 },
			{ email: "noreply@meezanbank.com", accountName: "MEEZANBANK", count: 2 },
			{ email: "orders@daraz.pk", accountName: "Daraz", count: 1 },
		]);
	});

	it("skips excluded addresses", () => {
		expect(
			suggestions
				.rankSenderSuggestions([hbl, shop], new Set(["alerts@hbl.com"]))
				.map((s) => s.email),
		).toEqual(["orders@daraz.pk"]);
	});

	it("returns at most five senders", () => {
		const many = Array.from({ length: 8 }, (_, i) => ({
			name: null,
			address: `alerts@bank${i}.com`,
		}));
		expect(suggestions.rankSenderSuggestions(many, new Set())).toHaveLength(5);
	});
});

describe("dismissSenderSuggestion", () => {
	it("remembers dismissed senders once each", async () => {
		await suggestions.dismissSenderSuggestion("Alerts@HBL.com");
		await suggestions.dismissSenderSuggestion("alerts@hbl.com");
		await suggestions.dismissSenderSuggestion("orders@daraz.pk");
		expect(await suggestions.getDismissedSenders()).toEqual([
			"alerts@hbl.com",
			"orders@daraz.pk",
		]);
	});
});
