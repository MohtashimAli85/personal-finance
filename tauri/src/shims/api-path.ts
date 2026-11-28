import { invoke } from "@tauri-apps/api/core";

export async function appCacheDir(): Promise<string> {
	return invoke<string>("pf_app_cache_dir");
}

export async function appDataDir(): Promise<string> {
	return invoke<string>("pf_app_data_dir");
}

export async function appLocalDataDir(): Promise<string> {
	return invoke<string>("pf_app_data_dir");
}

export async function cacheDir(): Promise<string> {
	return invoke<string>("pf_app_cache_dir");
}

export async function join(...paths: string[]): Promise<string> {
	const sep = (globalThis as { __PF_SEP__?: string }).__PF_SEP__ ?? "/";
	return paths
		.filter((part) => part.length > 0)
		.join(sep)
		.replace(/[\\/]+/g, sep);
}

export async function normalize(path: string): Promise<string> {
	return path;
}

export async function resolve(...paths: string[]): Promise<string> {
	return join(...paths);
}

export async function dirname(path: string): Promise<string> {
	const normalized = path.replace(/[\\/]+$/, "");
	const index = normalized.lastIndexOf("/");
	if (index <= 0) return index === 0 ? "/" : ".";
	return normalized.slice(0, index);
}

export async function basename(path: string, ext?: string): Promise<string> {
	const normalized = path.replace(/[\\/]+$/, "");
	const name = normalized.slice(normalized.lastIndexOf("/") + 1);
	if (ext && name.endsWith(ext)) return name.slice(0, name.length - ext.length);
	return name;
}

export async function extname(path: string): Promise<string> {
	const name = await basename(path);
	const index = name.lastIndexOf(".");
	return index <= 0 ? "" : name.slice(index);
}

export async function isAbsolute(path: string): Promise<boolean> {
	return path.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(path);
}

export async function sep(): Promise<string> {
	return "/";
}

export async function delimiter(): Promise<string> {
	return ":";
}
