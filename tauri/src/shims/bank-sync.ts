import { z } from "zod";
import {
	acceptBankTransactions as accept,
	rejectBankTransactions as reject,
} from "@/lib/bank-review";
import { serverAction } from "@/lib/server-action";
import { id, optionalId } from "@/lib/validation";

export const syncBankTransactions = serverAction(z.void(), async () => {
	return {
		success: false,
		message: "Mail sync isn't available in this app yet.",
	};
});

export const acceptBankTransactions = serverAction(
	z.array(z.object({ id, categoryId: optionalId })).min(1),
	async (items) => {
		await accept(items);
		return undefined;
	},
);

export const rejectBankTransactions = serverAction(
	z.array(id).min(1),
	async (ids) => {
		await reject(ids);
		return undefined;
	},
);
