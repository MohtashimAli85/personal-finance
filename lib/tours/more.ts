import type { TourDefinition } from "./types";

export const moreTour: TourDefinition = {
	id: "more",
	matches: (pathname) => pathname === "/settings",
	steps: (examples) => [
		{
			element: '[data-tour="more-go-to"]',
			popover: {
				title: "Everything else",
				description: "Bank messages, goals and the AI coach.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="more-accounts"]',
			popover: {
				title: "Your accounts",
				description: `Tap an account to see its payments. Add one for every place you keep money: your bank, cash, ${examples.wallet}.`,
				side: "bottom",
			},
		},
	],
};
