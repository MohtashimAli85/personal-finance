import type { TourDefinition } from "./types";

export const transactionsTour: TourDefinition = {
	id: "transactions",
	matches: (pathname) => pathname === "/transactions",
	steps: () => [
		{
			element: '[data-tour="transaction-row"]',
			popover: {
				title: "Your transactions",
				description:
					"Every payment in or out of your accounts, newest first. Tap one to change it.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="transactions-account"]',
			popover: {
				title: "Pick an account",
				description:
					"See one account at a time, like only your bank or only your cash.",
				side: "top",
			},
		},
		{
			element: '[data-tour="transactions-filter"]',
			popover: {
				title: "Filter",
				description: "Find payments by text, date, category or amount.",
				side: "top",
			},
		},
		{
			element: '[data-tour="transactions-new"]',
			popover: {
				title: "Add with details",
				description:
					"Add a payment with every detail. For a quick one, use + at the bottom.",
				side: "top",
			},
		},
	],
};
