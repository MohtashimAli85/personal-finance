import { fetch as pluginFetch } from "@tauri-apps/plugin-http";

export const providerFetch: typeof fetch = pluginFetch;

// Windows sends Origin: http://tauri.localhost, which Ollama rejects with 403.
// An empty Origin is dropped by the plugin (unsafe-headers feature).
export const localServerFetch: typeof fetch = (input, init) => {
	const headers = new Headers(init?.headers);
	headers.set("Origin", "");
	return pluginFetch(input, { ...init, headers });
};
