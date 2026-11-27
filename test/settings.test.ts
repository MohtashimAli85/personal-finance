import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./db-test-utils";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let settings: typeof import("@/lib/settings");

const newKey = () => crypto.randomBytes(32).toString("hex");

beforeAll(async () => {
	ctx = await createTestDb();
	settings = await import("@/lib/settings");
});

afterAll(() => ctx.cleanup());

beforeEach(async () => {
	process.env.APP_SECRET_KEY = newKey();
	delete process.env.GROQ_API_KEY;
	delete process.env.GEMINI_API_KEY;
	await ctx.db.delete(ctx.schema.app_settings).run();
});

describe("AI key settings", () => {
	it("stores keys encrypted and reads them back", async () => {
		await settings.storeApiKey("groq", "gsk_secret_value_123456");

		const row = await ctx.db.select().from(ctx.schema.app_settings).get();
		expect(row?.value).toBeDefined();
		expect(row?.value).not.toContain("gsk_secret_value_123456");

		expect(await settings.getApiKey("groq")).toBe("gsk_secret_value_123456");
		expect((await settings.getAiKeyStatus()).providers).toEqual({
			groq: "stored",
			gemini: "none",
			anthropic: "none",
			openai: "none",
		});
	});

	it("replaces an existing key", async () => {
		await settings.storeApiKey("groq", "gsk_first_value_1234567");
		await settings.storeApiKey("groq", "gsk_second_value_123456");
		expect(await settings.getApiKey("groq")).toBe("gsk_second_value_123456");
		expect(
			await ctx.db.select().from(ctx.schema.app_settings).all(),
		).toHaveLength(1);
	});

	it("prefers the environment over the stored key", async () => {
		await settings.storeApiKey("gemini", "AIza_stored_value_12345");
		process.env.GEMINI_API_KEY = "AIza_env_value_123456789";
		expect(await settings.getApiKey("gemini")).toBe("AIza_env_value_123456789");
		expect((await settings.getAiKeyStatus()).providers.gemini).toBe("env");
	});

	it("reports a key encrypted under a lost secret as unreadable", async () => {
		await settings.storeApiKey("groq", "gsk_secret_value_123456");
		process.env.APP_SECRET_KEY = newKey();
		expect(await settings.getApiKey("groq")).toBeNull();
		expect((await settings.getAiKeyStatus()).providers.groq).toBe("unreadable");
	});

	it("never exposes key material in the status", async () => {
		await settings.storeApiKey("groq", "gsk_secret_value_123456");
		expect(JSON.stringify(await settings.getAiKeyStatus())).not.toContain(
			"gsk_",
		);
	});

	it("removes a stored key", async () => {
		await settings.storeApiKey("groq", "gsk_secret_value_123456");
		await settings.removeApiKey("groq");
		expect(await settings.getApiKey("groq")).toBeNull();
	});

	it("reports canStore based on the secret key", async () => {
		expect((await settings.getAiKeyStatus()).canStore).toBe(true);
		delete process.env.APP_SECRET_KEY;
		expect((await settings.getAiKeyStatus()).canStore).toBe(false);
	});
});

describe("profile", () => {
	it("stores, reads back and clears profile fields", async () => {
		expect(await settings.getProfile()).toEqual({
			name: "",
			about: "",
			style: "",
		});
		await settings.storeProfile({
			name: "Mo",
			about: "Paid on the 1st, saving for a car.",
			style: "",
		});
		expect(await settings.getProfile()).toEqual({
			name: "Mo",
			about: "Paid on the 1st, saving for a car.",
			style: "",
		});
		await settings.storeProfile({
			name: "",
			about: "Updated",
			style: "Be blunt",
		});
		expect(await settings.getProfile()).toEqual({
			name: "",
			about: "Updated",
			style: "Be blunt",
		});
		const keys = (await ctx.db.select().from(ctx.schema.app_settings).all())
			.map((row) => row.key)
			.sort();
		expect(keys).toEqual(["profile_about", "profile_style"]);
	});
});

describe("secret store driver", () => {
	it("supports set/get/delete/has through settings functions", async () => {
		const { setSecretStore } = await import("@/lib/secret-store");
		const values = new Map<string, string>();
		setSecretStore({
			async getSecret(name) {
				return values.get(name) ?? null;
			},
			async setSecret(name, value) {
				values.set(name, value);
			},
			async deleteSecret(name) {
				values.delete(name);
			},
			async hasSecret(name) {
				return values.has(name);
			},
		});
		try {
			expect((await settings.getAiKeyStatus()).canStore).toBe(true);
			await settings.storeApiKey("groq", "gsk_fake_store_12345678");
			expect(await settings.getApiKey("groq")).toBe("gsk_fake_store_12345678");
			expect((await settings.getAiKeyStatus()).providers.groq).toBe("stored");
			expect(JSON.stringify(await settings.getAiKeyStatus())).not.toContain(
				"gsk_fake_store_12345678",
			);
			await settings.removeApiKey("groq");
			expect(await settings.getApiKey("groq")).toBeNull();
			expect((await settings.getAiKeyStatus()).providers.groq).toBe("none");
		} finally {
			setSecretStore(null);
		}
	});
});
