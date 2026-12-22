import { toDateKey } from "@/lib/date";

const MAX_ENTRIES = 20;

const entries = new Map<string, unknown>();
let version = 0;

const keyFor = (url: string) => {
	const { pathname, search } = new URL(url, "http://localhost");
	return `${toDateKey(new Date())}|${pathname}${search}`;
};

export async function cachedPage<T>(
	url: string,
	load: () => Promise<T>,
): Promise<T> {
	const key = keyFor(url);
	if (entries.has(key)) return entries.get(key) as T;
	const startVersion = version;
	const result = await load();
	if (startVersion === version) {
		entries.set(key, result);
		if (entries.size > MAX_ENTRIES) {
			entries.delete(entries.keys().next().value as string);
		}
	}
	return result;
}

export function clearPageCache() {
	version += 1;
	entries.clear();
}
