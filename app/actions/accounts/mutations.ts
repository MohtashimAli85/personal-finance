"use server";
import { z } from "zod";
import { getBudgetSwitchInfo as getBudgetSwitchInfoFromDb } from "@/lib/account";
import {
	archiveAccountRecord,
	createAccountRecord,
	deleteAccountRecord,
	renameAccountRecord,
	setAccountTypeRecord,
} from "@/lib/account-mutations";
import { serverAction } from "@/lib/server-action";
import { cents, id, optionalId, requiredText } from "@/lib/validation";

export const createAccount = serverAction(
	z.object({
		name: requiredText("Account name"),
		initialBalance: cents,
		offBudget: z.boolean().default(false),
	}),
	async ({ name, initialBalance, offBudget }) => {
		await createAccountRecord({
			name,
			startingBalance: initialBalance,
			offBudget,
		});
		return { success: true, message: "Account created successfully!" };
	},
);

export const renameAccount = serverAction(
	z.object({ id, name: requiredText("Account name") }),
	async ({ id, name }) => {
		await renameAccountRecord(id, name);
		return undefined;
	},
);

export const setAccountType = serverAction(
	z.object({ id, accountType: z.enum(["on_budget", "off_budget"]) }),
	async ({ id, accountType }) => {
		await setAccountTypeRecord(id, accountType);
		return undefined;
	},
);

export async function getBudgetSwitchInfo(accountId: string) {
	return getBudgetSwitchInfoFromDb(accountId);
}

export const archiveAccount = serverAction(
	z.object({ id, transferAccountId: optionalId }),
	async ({ id, transferAccountId }) => {
		await archiveAccountRecord(id, transferAccountId);
		return undefined;
	},
);

export const deleteAccount = serverAction(id, async (accountId) => {
	await deleteAccountRecord(accountId);
	return undefined;
});
