import type { TourDefinition } from "./types";

export const bankTransactionsTour: TourDefinition = {
	id: "bank-transactions",
	matches: (pathname) => pathname === "/bank-transactions",
	steps: (examples) => [
		{
			popover: {
				title: "Payments from your bank emails",
				description:
					"Your bank emails you after each payment. The app reads those emails so you don't have to type them.",
			},
		},
		{
			element: '[data-tour="bank-connect"]',
			popover: {
				title: "Connect Gmail",
				description:
					"Do this once. The app only reads emails from the senders you choose.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="bank-senders"]',
			popover: {
				title: "Your bank's emails",
				description: `Choose the email addresses your bank sends alerts from, like ${examples.bank}.`,
				side: "bottom",
			},
		},
		{
			element: '[data-tour="bank-sync"]',
			popover: {
				title: "Check for new payments",
				description: "Tap Sync to read new bank emails.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="bank-review"]',
			popover: {
				title: "Check before adding",
				description:
					"New payments wait here. Pick a category and tap ✓ to add it to your budget, or ✗ to remove it.",
				side: "bottom",
			},
		},
	],
};
