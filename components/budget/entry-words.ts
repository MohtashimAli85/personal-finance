export type EntryWords = {
	title: string;
	description: string;
	placeholder?: string;
	boxLabel: string;
	maxLength: number;
	hint?: string;
	submit: string;
	found: string;
	editLabel: string;
	editTitle: string;
};

export const BANK_WORDS: EntryWords = {
	title: "Add from a bank message",
	description: "Add a transaction from a bank message",
	placeholder: "Paste one or more bank messages here",
	boxLabel: "Bank message",
	maxLength: 5000,
	submit: "Read message",
	found: "payments",
	editLabel: "Edit message",
	editTitle: "Edit payment",
};

export const TYPED_WORDS: EntryWords = {
	title: "Quick add",
	description: "Describe the transactions",
	boxLabel: "Describe the transactions",
	maxLength: 2000,
	hint: "One per line, like a quick note.",
	submit: "Next",
	found: "entries",
	editLabel: "Edit text",
	editTitle: "Edit entry",
};
