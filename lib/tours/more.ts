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
		{
			element: '[data-tour="more-hide-amounts"]',
			popover: {
				title: "Hide amounts",
				description: "Hide the numbers when someone is looking at your screen.",
				side: "top",
			},
		},
		{
			element: '[data-tour="settings-region"]',
			popover: {
				title: "Region and currency",
				description: "Change your country, currency and how numbers are shown.",
				side: "top",
			},
		},
		{
			element: '[data-tour="settings-ai"]',
			popover: {
				title: "AI helper (optional)",
				description:
					"Let AI sort what you type into categories and answer questions about your money. Download one that runs on this phone, or add a key for an online AI. An online AI sees what you send it.",
				side: "top",
			},
		},
		{
			element: '[data-tour="settings-backup"]',
			popover: {
				title: "Back up",
				description:
					"Your data lives only on this phone. Make a backup now and then.",
				side: "top",
			},
		},
	],
};
