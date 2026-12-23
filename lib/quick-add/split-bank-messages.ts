import { looksLikeTransaction } from "@/lib/bank-parsers/helpers";
import { readBankMessage } from "./bank-message";

const HAS_AMOUNT = /(?:\brs\.?|\bpkr|₨)\s*\d/i;
const DETAIL_LINE =
	/^(?:(?:available|current|remaining|new)\s+)?(?:balance|fee|charges)\b/i;

const isDropped = (line: string) =>
	HAS_AMOUNT.test(line) && !DETAIL_LINE.test(line);

export const tidyLines = (text: string) =>
	text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.join("\n");

export function splitBankMessages(text: string, localDay: string) {
	const reads = (part: string) => readBankMessage(part, localDay) !== null;
	const messages: string[] = [];
	let skipped = 0;
	for (const paragraph of tidyLines(text).split(/\n{2,}/)) {
		const lines = paragraph.split("\n").filter(Boolean);
		const reading = lines.filter(reads);
		const others = lines.filter((line) => !reading.includes(line));
		if (reading.length < 2 && reads(paragraph)) {
			messages.push(paragraph.trim());
			if (reading.length === 1) {
				skipped += others.filter(looksLikeTransaction).length;
			}
			continue;
		}
		messages.push(...reading);
		skipped += others.filter(isDropped).length;
	}
	if (messages.length <= 1 && reads(text)) {
		return { messages: [text], skipped: messages.length ? skipped : 0 };
	}
	return { messages, skipped };
}
