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

export interface QuickAddAlias {
	name: string;
	categoryId: string;
}

export interface QuickAddParse {
	amount: number | null;
	date: string;
	account: QuickAddAccount | null;
	category: QuickAddCategory | null;
	aliasWord: string | null;
	notes: string | null;
}

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const AMOUNT = new RegExp(
	String.raw`(?<![\p{L}\p{N}.])((?:rs\.?|pkr|₨)\s*)?(${NUMBER}(?:\s*[+*]\s*${NUMBER})*)(\s*k)?((?:\s*(?:rs|pkr)\b|\/-))?(?![\p{L}\p{N}])`,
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

export function wordForms(word: string) {
	if (/[^aeiou]y$/i.test(word)) return [word, `${word.slice(0, -1)}ies`];
	if (/ies$/i.test(word)) return [word, `${word.slice(0, -3)}y`];
	if (/(ss|sh|ch|x)es$/i.test(word)) return [word, word.slice(0, -2)];
	if (/(ss|sh|ch|x)$/i.test(word)) return [word, `${word}es`];
	if (/s$/i.test(word) && word.length > 3) return [word, word.slice(0, -1)];
	return [word, `${word}s`];
}

function namePattern(name: string) {
	const words = name
		.trim()
		.split(/\s+/)
		.map((word) => {
			const forms = wordForms(word).map((form) =>
				escapeRegExp(form).replace(/'/g, "'?"),
			);
			return `(?:${forms.join("|")})`;
		});
	return new RegExp(
		`(?<![\\p{L}\\p{N}])${words.join("\\s+")}(?![\\p{L}\\p{N}])`,
		"iu",
	);
}

const cut = (text: string, index: number, length: number) =>
	`${text.slice(0, index)} ${text.slice(index + length)}`;

const blank = (text: string, index: number, length: number) =>
	`${text.slice(0, index)}${" ".repeat(length)}${text.slice(index + length)}`;

// The longest name wins so "fast food" beats "food" and "sui gas" beats "gas";
// on a tie, the first one typed, then the first one listed.
function findName<T extends { name: string }>(text: string, items: T[]) {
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
	return best;
}

const KAL = /(?<![\p{L}\p{N}])kal(?![\p{L}\p{N}])/giu;

function takeDate(text: string, today: Date) {
	const source = text.replace(KAL, "yesterday");
	const found = en.GB.parse(source, today, { forwardDate: false })[0];
	if (!found) return { date: toDateKey(today), rest: text };
	return {
		date: toDateKey(found.start.date()),
		rest: cut(source, found.index, found.text.length),
	};
}

type AmountMatch = {
	index: number;
	length: number;
	cents: number;
	marked: boolean;
};

// A number that is part of a date ("12/11", "3 nov") is not an amount.
function amountMatches(text: string): AmountMatch[] {
	return [...text.matchAll(AMOUNT)]
		.filter(
			(found) =>
				!DATE_BEFORE.test(text.slice(0, found.index)) &&
				!DATE_AFTER.test(text.slice(found.index + found[0].length)),
		)
		.map((found) => {
			const value = evaluateExpression(found[2].replace(/[,\s]/g, ""));
			return {
				index: found.index,
				length: found[0].length,
				cents: value && value > 0 ? toCents(value * (found[3] ? 1000 : 1)) : 0,
				marked: Boolean(found[1] || found[3] || found[4]),
			};
		})
		.filter((match) => match.cents > 0);
}

export function hasAmount(text: string) {
	return amountMatches(text).length > 0;
}

function takeAmount(text: string) {
	const matches = amountMatches(text);
	const chosen =
		matches.find((match) => match.marked) ?? matches[matches.length - 1];
	if (!chosen) return { amount: null, rest: text };
	return {
		amount: chosen.cents,
		rest: cut(text, chosen.index, chosen.length),
	};
}

type Candidate = {
	kind: "account" | "category" | "alias";
	id: string;
	name: string;
};

function nameCandidates(
	categories: QuickAddCategory[],
	aliases: QuickAddAlias[],
	accounts: QuickAddAccount[],
) {
	const terms: Candidate[] = [
		...categories.map((category) => ({
			kind: "category" as const,
			id: category.id,
			name: category.name,
		})),
		...aliases.flatMap((alias) =>
			categories.some((category) => category.id === alias.categoryId)
				? [{ kind: "alias" as const, id: alias.categoryId, name: alias.name }]
				: [],
		),
	];
	const accountNames: Candidate[] = accounts.map((account) => ({
		kind: "account" as const,
		id: account.id,
		name: account.name,
	}));
	return { terms, accountNames };
}

// Takes the longest name across accounts, categories and aliases, then the
// longest of the other kind in what is left, so "250 bank charges" keeps the
// category and "500 food from moms money" still finds both.
// A matched account is always removed; a matched category name is removed too,
// but a word alias ("petrol") or a plural form stays in the text as notes.
function takeNames(
	text: string,
	categories: QuickAddCategory[],
	aliases: QuickAddAlias[],
	accounts: QuickAddAccount[],
) {
	const { terms, accountNames } = nameCandidates(categories, aliases, accounts);
	const first = findName(text, [...terms, ...accountNames]);
	const second = findName(
		first ? blank(text, first.index, first.length) : text,
		first?.item.kind === "account" ? terms : accountNames,
	);
	const taken = [first, second].filter((match) => match !== null);
	const accountMatch = taken.find((match) => match.item.kind === "account");
	const termMatch = taken.find((match) => match.item.kind !== "account");
	const termWord = termMatch
		? text.slice(termMatch.index, termMatch.index + termMatch.length)
		: null;
	const keepTerm =
		termMatch &&
		(termMatch.item.kind === "alias" ||
			termWord?.toLowerCase() !== termMatch.item.name.toLowerCase());
	let rest = text;
	if (accountMatch) rest = blank(rest, accountMatch.index, accountMatch.length);
	if (termMatch && !keepTerm)
		rest = blank(rest, termMatch.index, termMatch.length);
	return {
		account: accounts.find((item) => item.id === accountMatch?.item.id) ?? null,
		category: categories.find((item) => item.id === termMatch?.item.id) ?? null,
		aliasWord: termMatch?.item.kind === "alias" ? termWord : null,
		rest,
	};
}

function toNotes(text: string) {
	const words = text
		.split(/\s+/)
		.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
		.filter((word) => word && !FILLER.has(word.toLowerCase()));
	if (words.length === 0) return null;
	const notes = words.join(" ");
	return notes.charAt(0).toUpperCase() + notes.slice(1);
}

/** Reads "3000 fast food yesterday" into a transaction without any AI. The
 * account and category match names the user already has, then the word
 * aliases (built-in and learned); whatever is left over becomes the notes. */
export function parseQuickAdd(
	text: string,
	{
		categories,
		accounts,
		aliases = [],
		today = new Date(),
	}: {
		categories: QuickAddCategory[];
		accounts: QuickAddAccount[];
		aliases?: QuickAddAlias[];
		today?: Date;
	},
): QuickAddParse {
	const names = takeNames(text, categories, aliases, accounts);
	const amount = takeAmount(names.rest);
	const date = takeDate(amount.rest, today);
	return {
		amount: amount.amount,
		date: date.date,
		account: names.account,
		category: names.category,
		aliasWord: names.aliasWord,
		notes: toNotes(date.rest),
	};
}
