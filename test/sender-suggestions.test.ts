import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { createTestDb } from "./db-test-utils";

const mocks = vi.hoisted(() => ({
	credentials: { email: "me@gmail.com", appPassword: "x" } as {
		email: string;
		appPassword: string;
	} | null,
	fetchSenderCandidates: vi.fn(),
}));
vi.mock("@/lib/mail/credentials", () => ({
	getMailCredentials: async () => mocks.credentials,
}));
vi.mock("@/lib/mail/imap", () => ({
	fetchSenderCandidates: mocks.fetchSenderCandidates,
}));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let suggestions: typeof import("@/lib/mail/sender-suggestions");
let schema: typeof import("@/lib/db/schema");

beforeAll(async () => {
	ctx = await createTestDb();
	suggestions = await import("@/lib/mail/sender-suggestions");
	schema = await import("@/lib/db/schema");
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

describe("sender suggestion cache", () => {
	const hour = 60 * 60 * 1000;
	const scanned = [shop, hbl, meezan, hbl, meezan, hbl];

	beforeEach(() => {
		ctx.db.delete(schema.app_settings).run();
		mocks.credentials = { email: "me@gmail.com", appPassword: "x" };
		mocks.fetchSenderCandidates.mockReset();
		mocks.fetchSenderCandidates.mockResolvedValue(scanned);
	});

	it("has no cache before the first refresh", async () => {
		expect(await suggestions.getCachedSenderSuggestions()).toBeNull();
	});

	it("serves the refreshed suggestions from cache without another scan", async () => {
		const fresh = await suggestions.refreshSenderSuggestions();
		const cached = await suggestions.getCachedSenderSuggestions();
		expect(cached).toEqual({ suggestions: fresh, stale: false });
		expect(fresh.map((s) => s.email)).toEqual([
			"alerts@hbl.com",
			"noreply@meezanbank.com",
			"orders@daraz.pk",
		]);
		expect(mocks.fetchSenderCandidates).toHaveBeenCalledTimes(1);
	});

	it("marks the cache stale after 24 hours", async () => {
		await suggestions.refreshSenderSuggestions();
		const later = Date.now() + 25 * hour;
		expect((await suggestions.getCachedSenderSuggestions(later))?.stale).toBe(
			true,
		);
	});

	it("applies dismissals to cached results without refetching", async () => {
		await suggestions.refreshSenderSuggestions();
		await suggestions.dismissSenderSuggestion("orders@daraz.pk");
		const cached = await suggestions.getCachedSenderSuggestions();
		expect(cached?.suggestions.map((s) => s.email)).toEqual([
			"alerts@hbl.com",
			"noreply@meezanbank.com",
		]);
		expect(mocks.fetchSenderCandidates).toHaveBeenCalledTimes(1);
	});

	it("ignores a cache written for a different email", async () => {
		await suggestions.refreshSenderSuggestions();
		mocks.credentials = { email: "other@gmail.com", appPassword: "x" };
		expect(await suggestions.getCachedSenderSuggestions()).toBeNull();
	});
});
