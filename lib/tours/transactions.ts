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
			element: '[data-tour="transactions-filter"]',
			popover: {
				title: "Filter",
				description: "Find payments by text, date, category or amount.",
				side: "top",
			},
		},
	],
};
