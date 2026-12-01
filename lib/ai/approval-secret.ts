import crypto from "node:crypto";

const processSecret = crypto.randomBytes(32);

export function toolApprovalSecret(): Uint8Array {
	const appSecret = process.env.APP_SECRET_KEY;
	if (!appSecret) return processSecret;
	return crypto
		.createHmac("sha256", appSecret)
		.update("tool-approval")
		.digest();
}
