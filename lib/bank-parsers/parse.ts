import {
	BANK_FEE_TITLE,
	buildFieldStop,
	detectDirectionBeside,
	detectDirectionNear,
	extractAmountMatch,
	extractFee,
	extractLabeledField,
	FALLBACK_TITLE,
	formatAccountTitle,
	isCompletedMovement,
	normalizeDate,
	resolveDate,
} from "./helpers";
import { isBankCharge, readPayee } from "./payee";
import type { BankEmail, ParsedBankTransaction } from "./types";

// Label vocabulary shared by most bank alert emails. Labels run together on one
// line, so each one also marks where the previous field's value ends.
const LABELS = [
	"Mode",
	"Merchant(?:\\s+Name)?",
	"Terminal(?:\\s+Name)?",
	"Beneficiary(?:\\s+Account)?(?:\\s+Title)?(?:\\s+Name)?",
	"Payee(?:\\s+Name)?",
	"Recipient(?:\\s+Name)?",
	"To\\s+Account",
	"From\\s+Account",
	"Account(?:\\s+Number)?",
	"Branch",
	"Description",
	"Narration",
	"Particulars",
	"Reference(?:\\s+(?:No|Number|ID))?",
	"Transaction\\s+(?:Date|Time|ID|Ref|Reference|Type|Amount)",
	"Date(?:\\s+and\\s+Time)?",
	"Time",
	"Amount",
	"Available\\s+Balance",
	"Balance",
	"Fee",
	"Charges",
];

const FIELD_STOP = buildFieldStop(LABELS);

// At least one of these must appear for the mail to be treated as an account
// alert at all.
const BANKING_CONTEXT =
	/\b(account|card|balance|transaction|txn|transfer|wallet|atm|statement|debited|credited)\b|a\/c|ac#/i;

const DESCRIPTION_FIELDS = [
	"Merchant(?:\\s+Name)?",
	"Payee(?:\\s+Name)?",
	"Recipient(?:\\s+Name)?",
	"Beneficiary\\s+Account\\s+Title",
	"Beneficiary(?:\\s+Account)?(?:\\s+Name)?",
	"Narration",
	"Particulars",
	"Description",
	"Terminal(?:\\s+Name)?",
	"To\\s+Account",
	"Mode",
];

const DATE_FIELDS = [
	"Transaction\\s+Date",
	"Date\\s+and\\s+Time",
	"Value\\s+Date",
	"Date",
];

function describe(text: string): string {
	for (const label of DESCRIPTION_FIELDS) {
		const value = extractLabeledField(text, label, FIELD_STOP);
		if (!value) continue;
		const formatted = formatAccountTitle(value);
		if (formatted && formatted !== FALLBACK_TITLE) return formatted;
	}

	const payee = readPayee(text);
	if (payee) {
		const formatted = formatAccountTitle(payee);
		if (formatted !== FALLBACK_TITLE) return formatted;
	}

	// Unlabeled phrasing: "... at SHELL PETROL on ...", "... to JOHN SMITH."
	// The name must start with a letter so "at 20:11:24" is not read as one.
	const inline = text.match(
		/\b(?:at|to|from|by|towards)\s+([A-Z][A-Z0-9&.'-]+(?:\s+[A-Z0-9&.'-]+){0,4})/,
	);
	if (inline?.[1]) {
		const formatted = formatAccountTitle(inline[1]);
		if (formatted && formatted !== FALLBACK_TITLE) return formatted;
	}

	// No counterparty, but the channel is named: "received a QR payment".
	const channel = text.match(/\b([A-Z]{2,})\s+(payment|transfer)\b/i);
	if (channel)
		return `${channel[1].toUpperCase()} ${channel[2][0].toUpperCase()}${channel[2].slice(1).toLowerCase()}`;

	return FALLBACK_TITLE;
}

const payeeOf = (description: string) =>
	isBankCharge(description) ? BANK_FEE_TITLE : description;

function parseBody(email: BankEmail): ParsedBankTransaction | null {
	const text = email.body;

	// Without a banking noun this is not an account alert. Job ads quoting
	// salaries and newsletters quoting prices otherwise sail through.
	const banking = BANKING_CONTEXT.test(text);
	if (!banking && !(email.userPicked && isCompletedMovement(text))) return null;

	const match = extractAmountMatch(text);
	if (!match) return null;

	// The debit/credit word has to sit beside the amount, not merely appear
	// somewhere in the mail - that is what keeps marketing copy out.
	const type = detectDirectionNear(text, match.index);
	if (!type) return null;

	let bodyDate: string | null = null;
	for (const label of DATE_FIELDS) {
		bodyDate = normalizeDate(extractLabeledField(text, label, FIELD_STOP));
		if (bodyDate) break;
	}
	const date = resolveDate(bodyDate ?? normalizeDate(text), email.receivedAt);
	if (!date) return null;

	const fee = extractFee(text);
	const payee = describe(text);
	return {
		amount: match.amount,
		date,
		type,
		// Wallet texts end "NAME. Trx ID", where the name match keeps the "T".
		description: payeeOf(banking ? payee : payee.replace(/\.\s+[A-Z]$/, "")),
		...(fee ? { fee } : {}),
	};
}

const DECORATION = /\p{Extended_Pictographic}|\u200D|\uFE0F/gu;

// Wallet apps put the whole alert in the subject ("You sent Rs. 750 to Ahmed
// Khan") and fill the body with marketing, so the subject is read first.
function parseSubject(email: BankEmail): ParsedBankTransaction | null {
	const subject = (email.subject ?? "")
		.replace(DECORATION, "")
		.replace(/!+\s*$/, "")
		.trim();
	const match = extractAmountMatch(subject);
	if (!match) return null;

	const type = detectDirectionBeside(subject, match.index);
	const counterparty = subject
		.slice(match.index)
		.match(/\b(?:to|at|from)\s+(.+)$/i)?.[1];
	if (!type || !counterparty || /^your\b/i.test(counterparty)) return null;

	const date = resolveDate(null, email.receivedAt);
	if (!date) return null;

	return {
		amount: match.amount,
		date,
		type,
		description: payeeOf(formatAccountTitle(counterparty)),
	};
}

export const parseTransaction = (email: BankEmail) =>
	parseSubject(email) ?? parseBody(email);
