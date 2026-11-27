import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";

export interface SecretStore {
	getSecret(name: string, executor?: Executor): Promise<string | null>;
	setSecret(name: string, value: string, executor?: Executor): Promise<void>;
	deleteSecret(name: string, executor?: Executor): Promise<void>;
	hasSecret(name: string, executor?: Executor): Promise<boolean>;
	canStoreSecrets?(): boolean;
}

const ALGO = "aes-256-gcm";

export class SecretStoreError extends Error {}

function getKey(): Buffer {
	const secret = process.env.APP_SECRET_KEY;
	if (!secret) {
		throw new SecretStoreError(
			"APP_SECRET_KEY is not set. Refusing to store secrets unencrypted.",
		);
	}
	const key = Buffer.from(secret, "hex");
	if (key.length !== 32) {
		throw new SecretStoreError(
			"APP_SECRET_KEY must be a 32-byte hex string (run: openssl rand -hex 32).",
		);
	}
	return key;
}

function encrypt(plaintext: string): string {
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
	const encrypted = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

function decrypt(encrypted: string): string {
	const buffer = Buffer.from(encrypted, "base64");
	if (buffer.length < 28) {
		throw new SecretStoreError("Encrypted secret is malformed.");
	}
	const iv = buffer.subarray(0, 12);
	const tag = buffer.subarray(12, 28);
	const data = buffer.subarray(28);
	const decipher = crypto.createDecipheriv(ALGO, getKey(), iv);
	decipher.setAuthTag(tag);
	return Buffer.concat([decipher.update(data), decipher.final()]).toString(
		"utf8",
	);
}

const nodeSecretStore: SecretStore = {
	async getSecret(name, executor: Executor = db) {
		const row = await executor
			.select({ value: app_settings.value })
			.from(app_settings)
			.where(eq(app_settings.key, name))
			.get();
		if (!row?.value) return null;
		return decrypt(row.value);
	},
	async setSecret(name, value, executor: Executor = db) {
		const encrypted = encrypt(value);
		await executor
			.insert(app_settings)
			.values({ key: name, value: encrypted })
			.onConflictDoUpdate({
				target: app_settings.key,
				set: { value: encrypted, updated_at: sql`(datetime('now'))` },
			})
			.run();
	},
	async deleteSecret(name, executor: Executor = db) {
		await executor.delete(app_settings).where(eq(app_settings.key, name)).run();
	},
	async hasSecret(name, executor: Executor = db) {
		const row = await executor
			.select({ value: app_settings.value })
			.from(app_settings)
			.where(eq(app_settings.key, name))
			.get();
		return Boolean(row?.value);
	},
};

let activeStore: SecretStore = nodeSecretStore;

export function setSecretStore(store: SecretStore | null) {
	activeStore = store ?? nodeSecretStore;
}

export function canStoreSecrets(): boolean {
	if (activeStore !== nodeSecretStore) {
		return activeStore.canStoreSecrets?.() ?? true;
	}
	try {
		getKey();
		return true;
	} catch {
		return false;
	}
}

export function getSecret(
	name: string,
	executor: Executor = db,
): Promise<string | null> {
	return activeStore.getSecret(name, executor);
}

export function setSecret(
	name: string,
	value: string,
	executor: Executor = db,
): Promise<void> {
	return activeStore.setSecret(name, value, executor);
}

export function deleteSecret(
	name: string,
	executor: Executor = db,
): Promise<void> {
	return activeStore.deleteSecret(name, executor);
}

export function hasSecret(
	name: string,
	executor: Executor = db,
): Promise<boolean> {
	return activeStore.hasSecret(name, executor);
}
