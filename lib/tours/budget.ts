import type { TourDefinition } from "./types";

export const budgetTour: TourDefinition = {
	id: "budget",
	matches: (pathname) => pathname === "/budget",
	requiresAccount: true,
	steps: () => [
		{
			element: '[data-tour="left-to-plan-banner"]',
			popover: {
				title: "Left to plan",
				description:
					"Money waiting for a job. Hand it out to the categories below until this shows 0.",
				side: "bottom",
			},
		},
		{
			element: '[data-tour="budget-category"]',
			popover: {
				title: "Categories",
				description:
					"Tap a category to change how much you plan to spend on it. A red bar means you spent more than you planned.",
				side: "bottom",
			},
		},
	],
};
