"use server";

import { z } from "zod";
import { storeHouseExcludedCategories } from "@/lib/house-spend-categories";
import { serverAction } from "@/lib/server-action";

export const saveHouseExcludedCategories = serverAction(
	z.array(z.string()),
	async (ids) => {
		await storeHouseExcludedCategories(ids);
	},
);
