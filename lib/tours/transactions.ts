import type { TourDefinition } from "./types";

export const transactionsTour: TourDefinition = {
	id: "transactions",
	matches: (pathname) => pathname === "/transactions",
	steps: () => [
		{
			element: '[data-tour="transactions-source"]',
			popover: {
				title: "All or from bank",
				description:
					"All lists every payment, newest first. From bank holds bank messages waiting for your review.",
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
