import { normalizeCategoryGroupState } from "./bootstrap-shared";
import { sqlite } from "./client";
import { replaceAllRows } from "./restore";

export async function eraseDatabase() {
	replaceAllRows(sqlite);
	await normalizeCategoryGroupState();
}
