"use server";

import { onboardingSchema } from "@/lib/region";
import { serverAction } from "@/lib/server-action";
import { storeOnboarding } from "@/lib/settings";

export const completeOnboarding = serverAction(
	onboardingSchema,
	async (input) => {
		await storeOnboarding(input);
	},
);
