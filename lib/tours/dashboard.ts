import type { TourDefinition } from "./types";

export const dashboardTour: TourDefinition = {
	id: "dashboard",
	matches: (pathname) => pathname === "/",
	steps: (examples) => [
		{
			popover: {
				title: "Your home screen",
				description: "This shows where your money stands this month.",
			},
		},
		{
			element: '[data-tour="net-worth"]',
			popover: {
				title: "Net worth",
				description:
					"All your accounts added together. Tap Verify to check a balance matches your bank.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="left-to-plan"]',
			popover: {
				title: "Left to plan",
				description:
					"Money you haven't planned yet. Give it a job on the Budget tab.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="spent"]',
			popover: {
				title: "Spent this month",
				description: "Everything you've spent since the 1st.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="quick-add"]',
			popover: {
				title: "Add spending",
				description: `Tap here and type the amount and a category, like "${examples.quickAddByName}". With AI turned on in Settings, "${examples.quickAdd}" works too.`,
				side: "top",
			},
		},
		{
			element: '[data-tour="more-tab"]',
			popover: {
				title: "More",
				description:
					"Bank messages, goals, the AI coach and your accounts are here.",
				side: "top",
			},
		},
	],
};
