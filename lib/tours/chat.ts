import type { TourDefinition } from "./types";

export const chatTour: TourDefinition = {
	id: "chat",
	matches: (pathname) => pathname === "/chat",
	steps: () => [
		{
			element: '[data-tour="chat-composer"]',
			popover: {
				title: "Ask about your money",
				description:
					'Ask in plain words, like "Where did I spend most this month?"',
				side: "bottom",
			},
		},
		{
			popover: {
				title: "You stay in charge",
				description:
					"The coach can suggest changes, but nothing changes until you say yes. To use it, add an AI key under More → AI providers.",
			},
		},
		{
			element: '[data-tour="chat-history"]',
			popover: {
				title: "Past chats",
				description: "Open your earlier conversations here.",
				side: "bottom",
			},
		},
	],
};
