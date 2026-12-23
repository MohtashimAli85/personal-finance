export type BankSource = "gmail" | "sms" | "share";

export const SOURCE_COPY = {
	gmail: {
		intro: "Import transactions from the alert emails your bank sends.",
		sheetTitle: "Bank email settings",
		sheetDescription:
			"Choose which senders to import from, and manage the Gmail connection.",
		senderSection:
			"Only emails from these addresses are read. Each one imports into its own account.",
		senderLabel: "Bank sender email address",
		senderPlaceholder: "Sender address, e.g. alerts@bank.com",
		senderType: "email",
		syncNoun: "bank emails",
		unreadableOne: "bank email",
		unreadableMany: "bank emails",
		syncHint:
			"Sync to read your bank's alert emails and import the transactions.",
		senderHint:
			"Tell the app which address your bank sends alerts from, then sync.",
		tourSetup:
			"Connect Gmail, then pick the sender your bank's alert emails come from.",
		scanning: "Looking for bank senders in your Gmail…",
		unit: "email",
	},
	sms: {
		intro: "Import transactions from the SMS alerts your bank sends.",
		sheetTitle: "Bank SMS settings",
		sheetDescription:
			"Choose which SMS senders to read. Their messages stay on this phone unless you add a cloud AI key.",
		senderSection:
			"Only texts from these senders are read. Each one imports into its own account.",
		senderLabel: "Bank SMS sender",
		senderPlaceholder: "Sender name or number",
		senderType: "text",
		syncNoun: "bank SMS",
		unreadableOne: "bank SMS",
		unreadableMany: "bank SMS",
		syncHint: "Sync to read your bank's SMS and import the transactions.",
		senderHint: "Tell the app which sender your bank texts from, then sync.",
		tourSetup: "Allow SMS access, then pick the sender your bank texts from.",
		scanning: "Looking for bank senders in your SMS…",
		unit: "message",
	},
	share: {
		intro:
			"Add bank transactions from the bank messages you share with this app.",
		sheetTitle: "Bank messages",
		sheetDescription:
			"Bank messages are read only when you share or paste them.",
		senderSection: "",
		senderLabel: "Bank sender",
		senderPlaceholder: "Sender name or number",
		senderType: "text",
		syncNoun: "bank messages",
		unreadableOne: "bank message",
		unreadableMany: "bank messages",
		syncHint: "Share a bank message to this app to add it here.",
		senderHint: "Share a bank message to this app to add it here.",
		tourSetup:
			"Press and hold a bank message, tap Share, then pick Personal Finance.",
		scanning: "",
		unit: "message",
	},
} as const;
