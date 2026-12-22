import { clearPageCache } from "./page-cache";

let revalidateFn: (() => Promise<void>) | null = null;

export function setRevalidator(fn: () => Promise<void>) {
	revalidateFn = fn;
}

export async function revalidate() {
	clearPageCache();
	await revalidateFn?.();
}
