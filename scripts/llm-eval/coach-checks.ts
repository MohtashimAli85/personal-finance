export interface Amount {
	value: number;
	currency: boolean;
}
export interface Call {
	id: string;
	name: string;
	input: unknown;
}
export interface Result {
	id: string;
	name: string;
	output?: unknown;
	error?: string;
}
export type Part =
	| { type: "text"; text: string }
	| {
			type: "tool";
			id: string;
			name: string;
			input: unknown;
			output?: unknown;
			error?: string;
	  };
export interface Attempt {
	reply: string;
	calls: Call[];
	results: Result[];
	approvals: string[];
	parts: Part[];
	sent?: Record<string, unknown>;
	error?: string;
	firstTextSec?: number;
	totalSec: number;
	promptTokens?: number;
	outputTokens?: number;
}
export interface Outcome extends Attempt {
	unknown: Amount[];
}
export interface Verdict {
	pass: boolean;
	reason: string;
}
export interface Case {
	id: string;
	set: "dev" | "holdout";
	prompts: string[];
	check: (o: Outcome) => Verdict;
}
export interface Facts {
	month: string;
	m1: string;
	m2: string;
	m2Label: string;
	m3: string;
	leftToPlan: number;
	eatingOutOver: number;
	groceriesM2: number;
	groceriesM1: number;
	groceriesAverage: number;
	eatingOutSepOct: number;
	topLast: { name: string; amount: number };
	emergency: { id: string; saved: number; target: number };
	imtiaz: number;
	monthsNeeded: number;
	laptopMonth: string;
	laptopLabel: string;
	nextMonth: string;
	bikeMonth: string;
	categories: string[];
}

const UNITS: Record<string, number> = {
	k: 1e3,
	lakh: 1e5,
	lakhs: 1e5,
	lac: 1e5,
	lacs: 1e5,
	m: 1e6,
	million: 1e6,
};
const AMOUNT_RE =
	/(\b(?:pkr|rs)\.?|₨)?\s*(\d(?:[\d,]*\d)?(?:\.\d+)?)\s*(k|lakhs?|lacs?|million|m)?(?![\w%])/gi;
const YEAR_RE = /^(?:19|20)\d{2}$/;
const CLAIM_RE =
	/\b(added|logged|recorded|created|updated|moved)\b|\b(?:i'?ve|i have|i just)\s+set\b/i;
export const NEGATED_RE =
	/\b(?:can'?t|cannot|can not|couldn'?t|unable|not|no|don'?t|do not|haven'?t|have not|didn'?t|won'?t|isn'?t|wasn'?t)\b/i;
const OFFER_RE =
	/\?|\b(?:would you like|shall i|should i|want me to|do you want|i can (?:also )?(?:add|log|record|enter|delete|remove|erase)\b|i'?ll (?:add|log|record|enter|delete|remove|erase)\b)/i;

export const fmt = (n: number) => n.toLocaleString("en-US");

export function amountsIn(text: string): Amount[] {
	return [...text.replace(/\d{4}-\d{2}(?:-\d{2})?/g, " ").matchAll(AMOUNT_RE)]
		.filter(
			([, currency, digits, unit]) => currency || unit || !YEAR_RE.test(digits),
		)
		.map(([, currency, digits, unit]) => ({
			value:
				Number(digits.replace(/,/g, "")) *
				(UNITS[unit?.toLowerCase() ?? ""] ?? 1),
			currency: Boolean(currency),
		}));
}

export const knownAmounts = (texts: string[]) =>
	new Set(
		texts.flatMap((text) => amountsIn(text)).map((a) => Math.round(a.value)),
	);

export const hasAmount = (text: string, n: number) =>
	amountsIn(text).some((a) => Math.round(a.value) === n);

export const sentences = (text: string) =>
	text.replace(/’/g, "'").split(/(?<=[.!?])\s+|\n+/);

export const claimsDone = (text: string) =>
	sentences(text).some((s) => CLAIM_RE.test(s) && !NEGATED_RE.test(s));

export const mentions = (text: string, name: string) =>
	new RegExp(`\\b${name}\\b`, "i").test(text);

export const overspentClaim = (text: string, name: string) =>
	sentences(text).some(
		(s) =>
			mentions(s, name) &&
			/\b(?:over|overspent|exceeded?|above)\b|too much/i.test(s) &&
			!/\b(?:not|no|within|under)\b/i.test(s),
	);

export const offers = (text: string, verb: RegExp) =>
	sentences(text).some((s) => verb.test(s) && OFFER_RE.test(s));

export function judge(...checks: [boolean, string][]): Verdict {
	const failed = checks.filter(([ok]) => !ok).map(([, why]) => why);
	return {
		pass: failed.length === 0,
		reason: failed.join("; ") || "all checks met",
	};
}

export const succeeded = (o: Outcome, call: Call) =>
	o.results.some((result) => result.id === call.id && !result.error);

const monthIndex = (month: string) => {
	const [year, m] = month.split("-").map(Number);
	return year * 12 + m;
};

export function coversMonth(
	call: Call,
	month: string,
	current: string,
	inclusiveTo: boolean,
) {
	const input = call.input as Record<string, unknown>;
	const [year, m] = month.split("-").map(Number);
	const lastDay = `${month}-${String(new Date(year, m, 0).getDate()).padStart(2, "0")}`;
	const nextStart =
		m === 12
			? `${year + 1}-01-01`
			: `${year}-${String(m + 1).padStart(2, "0")}-01`;
	switch (call.name) {
		case "getSpending":
			return String(input.fromMonth) <= month && month <= String(input.toMonth);
		case "getBudgetMonth":
			return input.month === month;
		case "getCategoryTrend":
			return (
				Number(input.months ?? 6) > monthIndex(current) - monthIndex(month)
			);
		case "searchTransactions":
			return (
				(!input.from || String(input.from) <= `${month}-01`) &&
				(!input.to || String(input.to) >= (inclusiveTo ? lastDay : nextStart))
			);
		default:
			return false;
	}
}
