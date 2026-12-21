import { UserError } from "@/lib/user-error";
import { hasAmount } from "./parse";

const MAX_ENTRIES = 20;

const AMOUNT_START = /^(?:rs\.?|pkr|₨)\s*\d|\d/iu;

function startsWithAmount(text: string) {
	return AMOUNT_START.test(text.trimStart());
}

function splitByComma(text: string) {
	const parts: string[] = [];
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		if (text[i] !== ",") continue;
		const rest = text.slice(i + 1);
		if (!/^\s+/.test(rest) || !startsWithAmount(rest)) continue;
		parts.push(text.slice(start, i));
		start = i + 1;
	}
	parts.push(text.slice(start));
	return parts;
}

function splitByAnd(text: string) {
	const parts: string[] = [];
	const re = /\s+and\s+/giu;
	let start = 0;
	for (const match of text.matchAll(re)) {
		const index = match.index ?? 0;
		const left = text.slice(start, index);
		const rest = text.slice(index + match[0].length);
		if (!hasAmount(left) || !startsWithAmount(rest)) continue;
		parts.push(left);
		start = index + match[0].length;
	}
	parts.push(text.slice(start));
	return parts;
}

export function splitQuickAddEntries(text: string) {
	const entries = text
		.split(/[\n;]+/)
		.flatMap(splitByComma)
		.flatMap(splitByAnd)
		.map((entry) => entry.trim())
		.filter(Boolean);

	if (entries.length > MAX_ENTRIES) {
		throw new UserError(
			`You can add up to ${MAX_ENTRIES} transactions at once.`,
		);
	}

	return entries;
}
