import { revalidate } from "../lib/revalidate";

export function refresh() {
	void revalidate();
}

export function revalidatePath(_path: string, _type?: "layout" | "page") {
	void revalidate();
}

export function revalidateTag(_tag: string) {
	void revalidate();
}

export function unstable_cache<T extends (...args: unknown[]) => unknown>(
	fn: T,
): T {
	return fn;
}
