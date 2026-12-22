import { z } from "zod";
import { db, type Executor } from "@/lib/db";
import { categories as categoriesTable } from "@/lib/db/schema";
import { getSetting, setSetting } from "@/lib/settings-store";
import { BUILT_IN_ALIASES, BUILT_IN_INCOME_ALIASES } from "./built-in-aliases";
import type { QuickAddAlias } from "./parse";

const SETTING_KEY = "quick_add_aliases";
const storedSchema = z.record(z.string(), z.string());

export type LearnedAlias = { word: string; categoryId: string };

export function normalizeAliasWord(text: string) {
	return text.trim().toLowerCase();
}

export function resolveAliases(
	categories: { id: string; name: string; isIncome?: boolean }[],
	learned: Record<string, string>,
): QuickAddAlias[] {
	const idByName = new Map(
		categories.map((category) => [
			category.name.trim().toLowerCase(),
			category.id,
		]),
	);
	const incomeIds = categories
		.filter((category) => category.isIncome)
		.map((category) => category.id);
	// A user with one income category (say "Income") gets salary and bonus
	// lines there until they add Salary or Other income of their own.
	const soleIncomeId = incomeIds.length === 1 ? incomeIds[0] : undefined;
	const visibleIds = new Set(categories.map((category) => category.id));
	const byWord = new Map<string, string>();
	for (const [name, words] of Object.entries(BUILT_IN_ALIASES)) {
		const categoryId =
			idByName.get(name.toLowerCase()) ??
			(name in BUILT_IN_INCOME_ALIASES ? soleIncomeId : undefined);
		if (!categoryId) continue;
		for (const word of words) byWord.set(normalizeAliasWord(word), categoryId);
	}
	for (const [word, categoryId] of Object.entries(learned)) {
		if (visibleIds.has(categoryId))
			byWord.set(normalizeAliasWord(word), categoryId);
	}
	return [...byWord].map(([name, categoryId]) => ({ name, categoryId }));
}

function parseStored(raw: string | null): Record<string, string> {
	if (!raw) return {};
	try {
		const parsed = storedSchema.safeParse(JSON.parse(raw));
		return parsed.success ? parsed.data : {};
	} catch {
		return {};
	}
}

export async function learnedAliases(
	executor: Executor = db,
): Promise<Record<string, string>> {
	const stored = parseStored(await getSetting(SETTING_KEY, executor));
	const existing = new Set(
		(
			await executor
				.select({ id: categoriesTable.id })
				.from(categoriesTable)
				.all()
		).map((row) => row.id),
	);
	return Object.fromEntries(
		Object.entries(stored).filter(([, categoryId]) => existing.has(categoryId)),
	);
}

export async function learnAliases(
	pairs: LearnedAlias[],
	executor: Executor = db,
) {
	const learned = await learnedAliases(executor);
	for (const { word, categoryId } of pairs) {
		const key = normalizeAliasWord(word);
		if (key) learned[key] = categoryId;
	}
	await setSetting(SETTING_KEY, JSON.stringify(learned), executor);
}
