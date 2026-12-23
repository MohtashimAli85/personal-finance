const PAYEE_PHRASES = [
	/\b(?:sent|transferred|paid)\s+to\s+/i,
	/\bcharged\s+at\s+/i,
	/\bdebited\s+as\s+/i,
	/\breceived\s+from\s+/i,
];

const BANK_CHARGE =
	/\b(?:FED|SMS|excise(?:\s+duty)?|withholding\s+tax|(?:annual|card)\s+fees?)\b/i;
const CASH_WITHDRAWAL = /\bcash\s+withdr[ae]wn\b/i;
const NAME_WORD = /^(?=[A-Za-z0-9&.'/-]*[A-Za-z])[A-Za-z0-9][A-Za-z0-9&.'/-]*$/;
const NAME_STOP =
	/^(as|from|on|at|via|using|for|of|to|by|through|with|fee|tid|uan|ref|trx|txn|avl|available|balance|is|has|your|the|card|account|a\/c|ac)$/i;
const MASKED = /x{3,}/i;
const IBAN_LIKE = /^[A-Z]{2}\d{2}[A-Za-z0-9]{6,}$/;
const MAX_NAME_WORDS = 5;
const IN_ACCOUNT = /\s+in(?:to)?\s+(?:your|the|a\/?c|account)\b/i;

function readName(rest: string): string {
	const words: string[] = [];
	let named = 0;
	for (const token of rest.split(IN_ACCOUNT)[0].split(/\s+/).slice(0, 10)) {
		if (token === "-") {
			words.push(token);
			continue;
		}
		const word = token.replace(/[,;:]+$/, "");
		if (
			!NAME_WORD.test(word) ||
			NAME_STOP.test(word) ||
			MASKED.test(word) ||
			IBAN_LIKE.test(word)
		)
			break;
		words.push(word);
		named += 1;
		if (named === MAX_NAME_WORDS) break;
	}
	while (words.at(-1) === "-") words.pop();
	return words.join(" ");
}

export function readPayee(text: string): string | null {
	if (CASH_WITHDRAWAL.test(text)) return "Cash withdrawal";
	for (const phrase of PAYEE_PHRASES) {
		const match = phrase.exec(text);
		if (!match) continue;
		const name = readName(text.slice(match.index + match[0].length));
		if (name) return name;
	}
	return null;
}

export const isBankCharge = (name: string) => BANK_CHARGE.test(name);
