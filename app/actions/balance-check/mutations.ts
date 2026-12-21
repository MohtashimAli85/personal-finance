"use server";
import { z } from "zod";
import { saveBalanceCheckRecord } from "@/lib/balance-check";
import { serverAction } from "@/lib/server-action";
import { cents, id, optionalId } from "@/lib/validation";

/** Adjustment amounts are signed decimals: positive adds money to the account. */
export const saveBalanceCheck = serverAction(
	z.object({
		adjustments: z.array(
			z.object({
				accountId: id,
				categoryId: optionalId,
				amount: cents,
			}),
		),
	}),
	async ({ adjustments }) => {
		await saveBalanceCheckRecord(adjustments);
		return { success: true, message: "Balances verified." };
	},
);
