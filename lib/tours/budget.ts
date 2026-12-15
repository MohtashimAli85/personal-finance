import type { TourDefinition } from "./types";

export const budgetTour: TourDefinition = {
	id: "budget",
	matches: (pathname) => pathname === "/budget",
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
			element: '[data-tour="budget-group"]',
			popover: {
				title: "Groups",
				description:
					"A group holds related categories. Budgeted is what you planned, Available is what's left to spend.",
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
		{
			element: '[data-tour="budget-month"]',
			popover: {
				title: "Months",
				description: "Each month has its own plan. Move between months here.",
				side: "top",
			},
		},
		{
			element: '[data-tour="budget-menu"]',
			popover: {
				title: "Budget options",
				description: "Add a group or a category, or show hidden ones.",
				side: "top",
			},
		},
	],
};
