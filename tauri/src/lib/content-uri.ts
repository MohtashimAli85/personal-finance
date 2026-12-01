import { appCacheDir, join } from "@tauri-apps/api/path";
import { mkdir, readFile, remove, writeFile } from "@tauri-apps/plugin-fs";

export function isContentUri(path: string): boolean {
	return path.startsWith("content://");
}

async function cacheFile(extension: string): Promise<string> {
	const dir = await appCacheDir();
	await mkdir(dir, { recursive: true }).catch(() => undefined);
	const name = `pf-${Date.now()}-${Math.floor(Math.random() * 1e9)}.${extension}`;
	return join(dir, name);
}

export async function copyContentUriToCache(
	uri: string,
	extension: string,
): Promise<string> {
	const destination = await cacheFile(extension);
	await writeFile(destination, await readFile(uri));
	return destination;
}

export async function withLocalSource<T>(
	path: string,
	extension: string,
	run: (localPath: string) => Promise<T>,
): Promise<T> {
	if (!isContentUri(path)) return run(path);
	const local = await copyContentUriToCache(path, extension);
	try {
		return await run(local);
	} finally {
		await remove(local).catch(() => undefined);
	}
}

export async function withLocalDestination<T>(
	path: string,
	extension: string,
	run: (localPath: string) => Promise<T>,
): Promise<T> {
	if (!isContentUri(path)) return run(path);
	const local = await cacheFile(extension);
	try {
		const result = await run(local);
		await writeFile(path, await readFile(local));
		return result;
	} finally {
		await remove(local).catch(() => undefined);
	}
}
