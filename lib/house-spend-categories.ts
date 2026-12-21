import { db, type Executor } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/settings-store";

const HOUSE_EXCLUDED_KEY = "house_excluded_categories";

export async function getHouseExcludedCategories(
	executor: Executor = db,
): Promise<string[]> {
	return JSON.parse((await getSetting(HOUSE_EXCLUDED_KEY, executor)) ?? "[]");
}

export async function storeHouseExcludedCategories(
	ids: string[],
	executor: Executor = db,
) {
	await setSetting(HOUSE_EXCLUDED_KEY, JSON.stringify(ids), executor);
}

export async function seedHouseExcludedCategories(
	ids: string[],
	executor: Executor = db,
) {
	if ((await getSetting(HOUSE_EXCLUDED_KEY, executor)) !== null) return;
	await storeHouseExcludedCategories(ids, executor);
}
