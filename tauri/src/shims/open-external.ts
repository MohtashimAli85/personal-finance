import { openUrl } from "@tauri-apps/plugin-opener";

export function openExternal(url: string): boolean {
	if (!/^https?:\/\//.test(url)) return false;
	void openUrl(url);
	return true;
}
