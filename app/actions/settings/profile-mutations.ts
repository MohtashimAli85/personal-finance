"use server";

import { profileSchema } from "@/lib/profile-schema";
import { serverAction } from "@/lib/server-action";
import { storeProfile } from "@/lib/settings";

export const saveProfile = serverAction(profileSchema, async (profile) => {
	await storeProfile(profile);
	return {
		success: true,
		message: "Saved. The coach will use this from your next message.",
	};
});
