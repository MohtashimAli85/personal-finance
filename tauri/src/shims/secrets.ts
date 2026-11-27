export class SecretError extends Error {}

export function hasSecretKey(): boolean {
	return false;
}

export function encryptSecret(): string {
	throw new SecretError("Secret encryption isn't available in this app yet.");
}

export function decryptSecret(): string {
	throw new SecretError("Secret decryption isn't available in this app yet.");
}
