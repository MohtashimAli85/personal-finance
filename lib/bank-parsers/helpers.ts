import { Chrono, en } from "chrono-node";

// Day-first, which is the convention in PK/UK/EU alerts ("04/09/2026" is 4 Sep).
// Strict mode ignores casual words like "today" in marketing copy.
const dates = new Chrono(en.configuration.createConfiguration(true, true));

// Transactions are stored at midday UTC so a date-only alert can never drift
// across a day boundary when rendered in a local timezone.
const atMidday = (year: number, month: number, day: number) =>
	`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T12:00:00.000Z`;

export function normalizeDate(raw: string | null | undefined): string | null {
	if (!raw) return null;
	// A full date only: "24/7 helpline" must not read as 24 July.
	const found = dates
		.parse(raw)
		.find(({ start }) => start.isCertain("day") && start.isCertain("year"));
	if (!found) return null;
	const { start } = found;
	return atMidday(
		start.get("year") ?? 0,
		start.get("month") ?? 0,
		start.get("day") ?? 0,
	);
}

// Falls back to the email's own header date so an alert whose body omits a
// date still lands on the right day instead of being dropped entirely.
export function resolveDate(
	bodyDate: string | null,
	receivedAt: string | null | undefined,
): string | null {
	if (bodyDate) return bodyDate;
	if (!receivedAt) return null;
	const parsed = new Date(receivedAt);
	if (Number.isNaN(parsed.getTime())) return normalizeDate(receivedAt);
	return atMidday(
		parsed.getUTCFullYear(),
		parsed.getUTCMonth() + 1,
		parsed.getUTCDate(),
	);
}

const CURRENCY = String.raw`(?:PKR|RS\.?|INR|AED|SAR|USD|EUR|GBP|\$|₨|₹)`;
const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;

// "PKR 1,234.56", "Rs.1234", "$15.99", and the currency-last "1,250.00 PKR".
// Decimals are optional - not every bank sends them. A currency-last match
// must not be followed by another number, or "Ref 12345 PKR 1,000" would read
// the reference as the amount.
const AMOUNT_SOURCE = `${CURRENCY}\\s*${NUMBER}|${NUMBER}\\s*${CURRENCY}(?![A-Za-z]|\\s*\\d)`;
const AMOUNT_PATTERN = new RegExp(AMOUNT_SOURCE, "gi");

// Table-style alerts often print the figure with no currency at all
// ("Transaction Amount: 3,450.00").
const LABELED_AMOUNT = new RegExp(
	String.raw`\bAmount\s*[:-]+\s*${NUMBER}`,
	"gi",
);

export function extractAmountMatch(
	text: string,
): { amount: number; index: number } | null {
	for (const pattern of [AMOUNT_PATTERN, LABELED_AMOUNT]) {
		for (const match of text.matchAll(pattern)) {
			const amount = Number((match[1] ?? match[2]).replace(/,/g, ""));
			// Skip zero-value matches ("Fee: Rs.0") and keep looking - the real
			// transaction amount is usually the first non-zero figure.
			if (Number.isFinite(amount) && amount > 0) {
				return { amount, index: match.index ?? 0 };
			}
		}
	}
	return null;
}

const FEE = new RegExp(String.raw`\bfee\s*:?\s*${CURRENCY}\s*${NUMBER}`, "i");

export function extractFee(text: string): number | null {
	const fee = Number(FEE.exec(text)?.[1]?.replace(/,/g, ""));
	return Number.isFinite(fee) && fee > 0 ? fee : null;
}

export function extractAmount(text: string): number | null {
	return extractAmountMatch(text)?.amount ?? null;
}

// Verbs say which way the money moved. Nouns like "payment" or "credit" only
// hint at it: "You have received a QR payment" is income despite "payment".
const EXPENSE_VERBS =
	/\b(debited|deducted|withdrawn|spent|paid|sent|transferred|purchased|charged|used)\b/i;
const INCOME_VERBS = /\b(credited|received|deposited|added|refunded)\b/i;
const EXPENSE_NOUNS = /\b(debit|withdrawal|payment|purchase)\b/i;
const INCOME_NOUNS = /\b(credit|deposit|refund|remittance)\b/i;

// "credit card" and "debit card" name a card, not a direction: "your credit
// card was used for PKR 899" is a spend and "refunded to your debit card" is
// money coming back.
const CARD_NAMES = /\b(?:credit|debit)\s+card\b/gi;

export function detectDirection(text: string): "income" | "expense" | null {
	const words = text.replace(CARD_NAMES, "card");
	// Debit wording wins within a tier: "PKR 500 debited ... credited to
	// beneficiary" is an outgoing transfer described from both ends.
	if (EXPENSE_VERBS.test(words)) return "expense";
	if (INCOME_VERBS.test(words)) return "income";
	if (EXPENSE_NOUNS.test(words)) return "expense";
	if (INCOME_NOUNS.test(words)) return "income";
	return null;
}

const MOVEMENT_VERB = new RegExp(
	`${EXPENSE_VERBS.source}|${INCOME_VERBS.source}`,
	"i",
);
const UNFINISHED =
	/\b(?:is due|due (?:date|on|by)|payable|will be (?:debited|deducted|charged)|failed|unsuccessful|could not|insufficient)\b/i;

// Without a banking word, bill reminders and failed payments read like alerts.
export const isCompletedMovement = (text: string) =>
	MOVEMENT_VERB.test(text) && !UNFINISHED.test(text);

// How far from the amount a debit/credit word may sit and still be describing
// it. Real alerts put them in the same sentence ("PKR 640.00 sent from your
// account"); a newsletter quoting a salary range and using the word "paid"
// three paragraphs later is not a transaction.
const DIRECTION_PROXIMITY = 160;

/**
 * Direction word found near the amount. Far stricter than scanning the whole
 * body, which happily turns job alerts and newsletters into transactions.
 */
export function detectDirectionNear(
	text: string,
	amountIndex: number,
): "income" | "expense" | null {
	const window = text.slice(
		Math.max(0, amountIndex - DIRECTION_PROXIMITY),
		amountIndex + DIRECTION_PROXIMITY,
	);
	return detectDirection(window);
}

const WORD_BEFORE = /(\w+)\W*$/;
const WORD_AFTER = new RegExp(`^(?:${AMOUNT_SOURCE})\\W*(?<word>\\w+)`, "i");

/**
 * Direction word directly touching the amount ("sent Rs. 750", "Rs. 5,000
 * added"). Used for one-line subjects, where a looser window would let
 * "Rs. 500 off your first payment" through. "got" counts only here: "You got
 * Rs. 3,200 from X" is a receipt, but "you've got Rs. 500 cashback" in a body
 * is a promo.
 */
export function detectDirectionBeside(
	text: string,
	amountIndex: number,
): "income" | "expense" | null {
	const before = text.slice(0, amountIndex).match(WORD_BEFORE)?.[1] ?? "";
	const after = text.slice(amountIndex).match(WORD_AFTER)?.groups?.word ?? "";
	if (/^got$/i.test(before)) return "income";
	return detectDirection(`${before} ${after}`);
}

// Wording that marks a mail as a notice about money rather than a completed
// movement of it: OTPs, declines, statements, promos and card activations.
const NOTICE =
	/\b(?:declined|OTP (?:is|for)|one[- ]time password (?:\(OTP\) )?(?:is|for)|amount due|statement (?:for|is ready)|offer valid|off your|cashback (?:on|up to|is waiting)|earn [^.]*\bpoints|successfully activated|is now active|successfully logged (?:in|on))\b/i;

// A verification code (4-8 digits) tied to a passcode word or a "use code" /
// "code is" phrase. Transaction, reference and auth numbers in real alerts are
// not tied to these words, so those alerts still parse.
const VERIFICATION_CODE = new RegExp(
	[
		String.raw`\b(?:OTP|one[- ]time (?:password|passcode|PIN)|verification code|security code|login code|passcode)(?:\s*\(OTP\))?\s*(?:code\s*)?(?:is|for|:|=|-)?\s*\d{4,8}\b`,
		String.raw`\b(?:use|your|the|this|verification|security|login)\s+code\s*(?:is|:|-|=)?\s*\d{4,8}\b`,
		String.raw`\bcode\s*:?\s*\d{4,8}\s+to\s+(?:authori[sz]e|confirm|verify|complete)\b`,
		String.raw`\bdo not share\b[^.\n]{0,20}\d{4,8}\b`,
		String.raw`\b\d{4,8}\s+(?:is|as)\s+your\s+(?:OTP|one[- ]time (?:password|passcode|PIN)|verification code|passcode)\b`,
	].join("|"),
	"i",
);

export const FALLBACK_TITLE = "Bank Transaction";
export const BANK_FEE_TITLE = "Bank fee";
export const BANK_CHARGES_CATEGORY = "Bank charges";

export const POSTED =
	/\b(debited|credited|withdrawn|withdrawal|transferred)\b/i;

// Debit and credit alerts often end with the new balance, so that line only
// marks a notice (a biller receipt, say) when the mail moved no money.
const BALANCE_LINE = /\bcurrent balance is\b/i;

export const isNotice = (email: { subject: string | null; body: string }) => {
	const text = `${email.subject ?? ""} ${email.body}`;
	return (
		NOTICE.test(text) ||
		VERIFICATION_CODE.test(text) ||
		(BALANCE_LINE.test(text) && !POSTED.test(text))
	);
};

// A mail that names a positive amount with a direction word beside it is a
// transaction alert, even when the individual fields cannot be read. Used to
// tell a genuine parser gap apart from an ordinary non-transaction email.
export function looksLikeTransaction(text: string): boolean {
	const match = extractAmountMatch(text);
	if (!match) return false;
	return detectDirectionNear(text, match.index) !== null;
}

// Labels in these alerts run together on one line ("Merchant Name : X Branch :
// Y Transaction Date : Z"), so a capture must stop at whichever label is next.
export function buildFieldStop(labels: string[]): string {
	// The label must be followed by its colon to count as a stop. Without that
	// check a merchant genuinely called "MODE FASHION" or a terminal named
	// "CANTT BRANCH" would be truncated at the bare word.
	const alternatives = labels
		.map((label) => `\\s+${label}\\s*[:-]`)
		.concat("\\s+For\\s+Any\\s+Inquiry\\b", "$");
	return `(?=${alternatives.join("|")})`;
}

export function extractLabeledField(
	text: string,
	label: string,
	stop: string,
): string | null {
	// Labels appear as "Label :", "Label:" and sometimes "Label: :".
	const match = text.match(
		new RegExp(`${label}\\s*[:-]+\\s*(.+?)${stop}`, "i"),
	);
	return match?.[1]?.trim() || null;
}

// Normalize and clean a raw account/merchant string
// A lone initial such as "M." is not a payee name.
const INITIAL = /^[A-Za-z]\.$/;

export function formatAccountTitle(raw: string) {
	if (!raw) return "";
	let s = raw.replace(/\r?\n/g, " ").trim();
	// Strip leading/trailing separators left over from "Label: :" style labels
	s = s.replace(/^[:\s-]+/, "").replace(/[:\s-]+$/, "");
	// Drop long invoice/reference numbers (e.g. "1BILL INVOICES 100333027126")
	// that add no meaning to the description but bloat the row.
	s = s.replace(/\s+\d{8,}\b/g, "");
	// Remove service/rail tokens and masked account refs ("xxxBANK", "xxx1234"),
	// but only when the name has other words left - "MAIN BR" must not be
	// reduced to nothing. Turns "AHMED KHAN EASYPAISA-TELENOR-xxxBANK" into
	// "AHMED KHAN" while leaving "WALLET - Load Wallet" intact.
	const denoised = s
		.replace(/\b(EASYPAISA|TELENOR|IBFT|ACC|ACCOUNT|CNIC)\b/gi, "")
		.replace(/\bx{3,}\w*/gi, "")
		.trim();
	if (denoised.replace(/[\s-]+/g, "")) s = denoised;
	// Collapse separator runs left behind by the removals, then tidy the ends
	s = s
		.replace(/\s{2,}/g, " ")
		.replace(/\s*-{2,}\s*/g, " ")
		.replace(/^[:\s.-]+/, "")
		.replace(/[\s-]+$/, "")
		.trim();
	return s && !INITIAL.test(s) ? s : FALLBACK_TITLE;
}
