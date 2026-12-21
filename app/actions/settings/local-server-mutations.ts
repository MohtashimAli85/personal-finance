"use server";

import { z } from "zod";
import {
	localServerConfigSchema,
	removeLocalServerConfig,
	storeLocalServerConfig,
} from "@/lib/ai/local-server";
import { serverAction } from "@/lib/server-action";

export const saveLocalServer = serverAction(
	localServerConfigSchema,
	async (config) => {
		await storeLocalServerConfig(config);
		return { success: true, message: "Local server saved." };
	},
);

export const clearLocalServer = serverAction(z.undefined(), async () => {
	await removeLocalServerConfig();
	return { success: true, message: "Local server removed." };
});
