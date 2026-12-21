import type { TourDefinition } from "./types";

export const dashboardTour: TourDefinition = {
	id: "dashboard",
	matches: (pathname) => pathname === "/",
	requiresAccount: true,
	steps: (examples) => [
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
			element: '[data-tour="quick-add"]',
			popover: {
				title: "Add spending",
				description: `Tap here and type the amount and a category, like "${examples.quickAddByName}". With AI turned on in Settings, "${examples.quickAdd}" works too.`,
				side: "top",
			},
		},
	],
};
