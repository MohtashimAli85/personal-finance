// Hashes the Gmail (or SMS) message id rather than the parsed date/amount/description,
// so distinct transactions of the same amount on the same day are not mistaken for duplicates.
export async function hashEmailId(emailId: string) {
	const data = new TextEncoder().encode(emailId);
	const digest = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}
