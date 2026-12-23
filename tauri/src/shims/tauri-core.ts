function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function invoke<T>(
	cmd: string,
	args?: Record<string, unknown>,
): Promise<T> {
	const url = import.meta.env.VITE_DEV_BRIDGE_URL;
	if (!url) {
		throw new Error("VITE_DEV_BRIDGE_URL is not set");
	}
	for (;;) {
		const response = await fetch(`${url}/invoke`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ cmd, args }),
		});
		const data = (await response.json()) as
			| { ok: true; result: T; waiting?: boolean }
			| { ok: false; error: string };
		if (!data.ok) {
			throw new Error(data.error);
		}
		if (data.waiting) {
			await sleep(25);
			continue;
		}
		return data.result;
	}
}

export async function addPluginListener() {
	return { unregister: async () => {} };
}
