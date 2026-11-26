import { en } from "chrono-node";
import { toDateKey } from "@/lib/date";
import { evaluateExpression } from "@/lib/math-expression";
import { toCents } from "@/lib/money";

export interface QuickAddCategory {
	id: string;
	name: string;
	isIncome: boolean;
}

export interface QuickAddAccount {
	id: string;
	name: string;
}

export interface QuickAddParse {
	amount: number | null;
	date: string;
	account: QuickAddAccount | null;
	category: QuickAddCategory | null;
	notes: string | null;
}

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const AMOUNT = new RegExp(
	String.raw`(?<![\p{L}\p{N}.])(?:(?:rs\.?|pkr)\s*)?(${NUMBER}(?:\s*[+*]\s*${NUMBER})*)(k)?(?:\s*(?:rs|pkr)\b|\/-)?(?![\p{L}\p{N}])`,
	"giu",
);
const MONTH = String.raw`(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?`;
const DATE_BEFORE = new RegExp(String.raw`(?:\d[/-]|\b${MONTH}\s*)$`, "i");
const DATE_AFTER = new RegExp(String.raw`^(?:[/-]\d|\s*${MONTH}\b)`, "i");

const FILLER = new Set(
	"a an and at bought for from got in of on paid pay rs pkr received spent the to via with".split(
		" ",
	),
);

const escapeRegExp = (value: string) =>
	value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function namePattern(name: string) {
	const words = name
		.trim()
		.split(/\s+/)
		.map((word) => escapeRegExp(word).replace(/'/g, "'?"));
	return new RegExp(
		`(?<![\\p{L}\\p{N}])${words.join("\\s+")}(?![\\p{L}\\p{N}])`,
		"iu",
	);
}

const cut = (text: string, index: number, length: number) =>
	`${text.slice(0, index)} ${text.slice(index + length)}`;

// The longest name wins so "fast food" beats "food"; on a tie, the first one
// typed.
function takeName<T extends { name: string }>(text: string, items: T[]) {
	let best: { item: T; index: number; length: number } | null = null;
	for (const item of items) {
		if (!item.name.trim()) continue;
		const match = namePattern(item.name).exec(text);
		if (!match) continue;
		const better =
			!best ||
			item.name.length > best.item.name.length ||
			(item.name.length === best.item.name.length && match.index < best.index);
		if (better) best = { item, index: match.index, length: match[0].length };
	}
	if (!best) return { item: null, rest: text };
	return { item: best.item, rest: cut(text, best.index, best.length) };
}

function takeDate(text: string, today: Date) {
	const found = en.GB.parse(text, today, { forwardDate: false })[0];
	if (!found) return { date: toDateKey(today), rest: text };
	return {
		date: toDateKey(found.start.date()),
		rest: cut(text, found.index, found.text.length),
	};
}

// A number that is part of a date ("12/11", "3 nov") is not the amount.
function takeAmount(text: string) {
	const match = text
		.matchAll(AMOUNT)
		.find(
			(found) =>
				!DATE_BEFORE.test(text.slice(0, found.index)) &&
				!DATE_AFTER.test(text.slice(found.index + found[0].length)),
		);
	if (!match) return { amount: null, rest: text };
	const value = evaluateExpression(match[1].replace(/[,\s]/g, ""));
	const amount =
		value && value > 0 ? toCents(value * (match[2] ? 1000 : 1)) : 0;
	return {
		amount: amount > 0 ? amount : null,
		rest: cut(text, match.index, match[0].length),
	};
}

function toNotes(text: string) {
	const words = text
		.split(/\s+/)
		.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
		.filter((word) => word && !FILLER.has(word.toLowerCase()));
	return words.length > 0 ? words.join(" ") : null;
}

/** Reads "3000 fast food yesterday" into a transaction without any AI. The
 * account and category only match names the user already has; whatever is
 * left over becomes the notes. */
export function parseQuickAdd(
	text: string,
	{
		categories,
		accounts,
		today = new Date(),
	}: {
		categories: QuickAddCategory[];
		accounts: QuickAddAccount[];
		today?: Date;
	},
): QuickAddParse {
	const account = takeName(text, accounts);
	const category = takeName(account.rest, categories);
	const amount = takeAmount(category.rest);
	const date = takeDate(amount.rest, today);
	return {
		amount: amount.amount,
		date: date.date,
		account: account.item,
		category: category.item,
		notes: toNotes(date.rest),
	};
}
