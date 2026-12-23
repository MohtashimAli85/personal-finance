import { readBankMessage } from "./bank-message";

const HAS_AMOUNT = /(?:\brs\.?|\bpkr|₨)\s*\d/i;
const DETAIL_LINE =
	/^(?:(?:(?:available|avl\.?|current|remaining|new)\s+)?(?:bal|balance)\b|(?:fee|charges|time)\b|(?:transaction\s+)?date\b)/i;
const AMOUNT_FIELD = /^(?:transaction\s+)?amount\s*[:-]/i;

type Reads = (part: string) => boolean;

export const tidyLines = (text: string) =>
	text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.join("\n");

const isDetail = (line: string) => DETAIL_LINE.test(line);

function startingLines(lines: string[], reads: Reads) {
	const found = lines.filter(reads);
	const onlyField = found.length === 1 && AMOUNT_FIELD.test(found[0]);
	return onlyField ? [] : found;
}

function attach(message: string, details: string[], reads: Reads) {
	const joined = [message, ...details].join("\n");
	return reads(joined) ? joined : message;
}

function splitByLines(lines: string[], starts: string[], reads: Reads) {
	const messages: string[] = [];
	const leftovers: string[] = [];
	let early: string[] = [];
	for (const line of lines) {
		if (starts.includes(line)) {
			messages.push(attach(line, early, reads));
			early = [];
		} else if (!isDetail(line)) {
			leftovers.push(line);
		} else if (messages.length) {
			messages.push(attach(messages.pop() as string, [line], reads));
		} else {
			early.push(line);
		}
	}
	return { messages, leftovers };
}

function addParagraph(
	paragraph: string,
	messages: string[],
	leftovers: string[],
	reads: Reads,
) {
	const lines = paragraph.split("\n").filter(Boolean);
	const starts = startingLines(lines, reads);
	if (starts.length) {
		const split = splitByLines(lines, starts, reads);
		messages.push(...split.messages);
		leftovers.push(...split.leftovers);
	} else if (reads(paragraph)) {
		messages.push(paragraph.trim());
	} else if (messages.length && lines.every(isDetail)) {
		messages.push(attach(messages.pop() as string, lines, reads));
	} else {
		leftovers.push(...lines);
	}
}

const countDropped = (leftovers: string[]) =>
	leftovers.filter((line) => HAS_AMOUNT.test(line) && !isDetail(line)).length;

export function splitBankMessages(text: string, localDay: string) {
	const reads: Reads = (part) => readBankMessage(part, localDay) !== null;
	const messages: string[] = [];
	const leftovers: string[] = [];
	for (const paragraph of tidyLines(text).split(/\n{2,}/)) {
		addParagraph(paragraph, messages, leftovers, reads);
	}
	if (!messages.length && reads(text)) {
		return { messages: [text], skipped: 0 };
	}
	return { messages, skipped: countDropped(leftovers) };
}
