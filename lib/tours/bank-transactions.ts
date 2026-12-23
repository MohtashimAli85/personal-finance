import { SOURCE_COPY } from "@/app/bank-transactions/source-copy";
import type { TourDefinition } from "./types";

export const bankTransactionsTour: TourDefinition = {
	id: "bank-transactions",
	matches: (pathname) => pathname === "/bank-transactions",
	steps: (_examples, source) => [
		source === "share"
			? {
					element: '[data-tour="bank-share"]',
					popover: {
						title: "Add from a bank message",
						description: SOURCE_COPY.share.tourSetup,
						side: "bottom",
					},
				}
			: {
					element: '[data-tour="bank-connect"], [data-tour="bank-senders"]',
					popover: {
						title: "Set up your bank",
						description: SOURCE_COPY[source].tourSetup,
						side: "bottom",
					},
				},
		{
			element: '[data-tour="bank-review"]',
			popover: {
				title: "Add to your budget",
				description: "Pick a category, then tap Add to put it in your budget.",
				side: "bottom",
			},
		},
	],
};
