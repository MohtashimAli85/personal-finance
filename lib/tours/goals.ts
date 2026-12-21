import type { TourDefinition } from "./types";

export const goalsTour: TourDefinition = {
	id: "goals",
	matches: (pathname) => pathname === "/goals",
	steps: (examples) => [
		{
			popover: {
				title: "Goals",
				description: `Save up for something, like ${examples.goal}.`,
			},
		},
		{
			element: '[data-tour="goals-new"]',
			popover: {
				title: "Make a goal",
				description:
					"Pick an amount and a date. The app works out how much to put aside each month.",
				side: "bottom",
			},
		},
	],
};
