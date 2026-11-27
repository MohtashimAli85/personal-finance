import { invoke } from "@tauri-apps/api/core";
import type { Executor } from "@/lib/db";

export interface SecretStore {
	getSecret(name: string, executor?: Executor): Promise<string | null>;
	setSecret(name: string, value: string, executor?: Executor): Promise<void>;
	deleteSecret(name: string, executor?: Executor): Promise<void>;
	hasSecret(name: string, executor?: Executor): Promise<boolean>;
	canStoreSecrets?(): boolean;
}

export class SecretStoreError extends Error {}

let activeStore: SecretStore | null = null;

export function setSecretStore(store: SecretStore | null) {
	activeStore = store;
}

export function canStoreSecrets(): boolean {
	if (activeStore) return activeStore.canStoreSecrets?.() ?? true;
	return true;
}

export async function getSecret(
	name: string,
	executor?: Executor,
): Promise<string | null> {
	if (activeStore) return activeStore.getSecret(name, executor);
	return await invoke<string | null>("secret_get", { name });
}

export async function setSecret(
	name: string,
	value: string,
	executor?: Executor,
): Promise<void> {
	if (activeStore) return activeStore.setSecret(name, value, executor);
	await invoke("secret_set", { name, value });
}

export async function deleteSecret(
	name: string,
	executor?: Executor,
): Promise<void> {
	if (activeStore) return activeStore.deleteSecret(name, executor);
	await invoke("secret_delete", { name });
}

export async function hasSecret(
	name: string,
	executor?: Executor,
): Promise<boolean> {
	if (activeStore) return activeStore.hasSecret(name, executor);
	const value = await invoke<string | null>("secret_get", { name });
	return value !== null;
}
