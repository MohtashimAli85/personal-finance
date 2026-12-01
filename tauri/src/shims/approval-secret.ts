const sessionSecret = crypto.getRandomValues(new Uint8Array(32));

export function toolApprovalSecret(): Uint8Array {
	return sessionSecret;
}
