"use server";

import { z } from "zod";
import {
	copyBudgetFromMonth,
	getCategoryBudgetSuggestions as getCategoryBudgetSuggestionsFromDb,
	getCategoryGoalName,
	monthHasBudget,
} from "@/lib/budget";
import * as amounts from "@/lib/budget-mutations";
import * as structure from "@/lib/budget-structure";
import { prevMonthKey } from "@/lib/date";
import { serverAction } from "@/lib/server-action";
import { getRegionSettings } from "@/lib/settings";
import * as starter from "@/lib/starter-budget";
import {
	cents,
	id,
	monthKey,
	optionalId,
	requiredText,
} from "@/lib/validation";

export const setBudgetedAmount = serverAction(
	z.object({ categoryId: id, month: monthKey, amount: cents }),
	async ({ categoryId, month, amount }) => {
		await amounts.setBudgetedAmount(categoryId, month, amount);
	},
);

export const setCategoryCarryover = serverAction(
	z.object({ categoryId: id, month: monthKey, carryover: z.boolean() }),
	async ({ categoryId, month, carryover }) => {
		await amounts.setCategoryCarryover(categoryId, month, carryover);
	},
);

export const setCategoryRecurring = serverAction(
	z.object({
		categoryId: id,
		amount: cents.refine((value) => value >= 0, "Amount can't be negative"),
	}),
	async ({ categoryId, amount }) => {
		await amounts.setCategoryRecurring(categoryId, amount);
	},
);

export const transferBetweenCategories = serverAction(
	z.object({ fromId: id, toId: id, month: monthKey, amount: cents }),
	async ({ fromId, toId, month, amount }) => {
		await amounts.transferBetweenCategories(fromId, toId, month, amount);
	},
);

export const holdForNextMonth = serverAction(
	z.object({ month: monthKey, amount: cents }),
	async ({ month, amount }) => ({
		success: true,
		payload: { buffered: await amounts.holdForNextMonth(month, amount) },
	}),
);

export const resetHold = serverAction(monthKey, async (month) => {
	await amounts.resetHold(month);
});

/** Copies every category's assignment from the previous month into this one. */
export const copyPreviousMonthBudget = serverAction(
	monthKey,
	async (month) => ({
		success: true,
		payload: { copied: await copyBudgetFromMonth(prevMonthKey(month), month) },
	}),
);

export async function previousMonthHasBudget(month: string) {
	return monthHasBudget(prevMonthKey(month));
}

export const createBudgetGroup = serverAction(
	requiredText("Group name"),
	async (name) => {
		await structure.createBudgetGroup(name);
	},
);

export const createStarterBudget = serverAction(z.object({}), async () => {
	const created = await starter.createStarterBudget(
		(await getRegionSettings()).region,
	);
	return { success: true, payload: { created } };
});

export const renameBudgetGroup = serverAction(
	z.object({ groupId: id, name: requiredText("Group name") }),
	async ({ groupId, name }) => {
		await structure.renameBudgetGroup(groupId, name);
	},
);

export const deleteBudgetGroup = serverAction(id, async (groupId) => {
	await structure.deleteBudgetGroup(groupId);
});

export const reorderBudgetGroups = serverAction(
	z.array(id).min(1),
	async (groupIds) => {
		await structure.reorderBudgetGroups(groupIds);
	},
);

export const createBudgetCategory = serverAction(
	z.object({ groupId: id, name: requiredText("Category name") }),
	async ({ groupId, name }) => ({
		success: true,
		payload: { id: await structure.createBudgetCategory(groupId, name) },
	}),
);

export const moveBudgetCategory = serverAction(
	z.object({ categoryId: id, groupId: id }),
	async ({ categoryId, groupId }) => {
		await structure.moveBudgetCategory(categoryId, groupId);
	},
);

export const renameBudgetCategory = serverAction(
	z.object({ categoryId: id, name: requiredText("Category name") }),
	async ({ categoryId, name }) => {
		await structure.renameBudgetCategory(categoryId, name);
	},
);

export const deleteBudgetCategory = serverAction(
	z.object({ categoryId: id, transferToId: optionalId }),
	async ({ categoryId, transferToId }) => {
		await structure.deleteBudgetCategory(categoryId, transferToId);
	},
);

export async function getCategoryGoal(categoryId: string) {
	return await getCategoryGoalName(id.parse(categoryId));
}

export async function getCategoryBudgetSuggestions(
	categoryId: string,
	month: string,
) {
	return await getCategoryBudgetSuggestionsFromDb(
		id.parse(categoryId),
		monthKey.parse(month),
	);
}

export const setCategoryHidden = serverAction(
	z.object({ categoryId: id, hidden: z.boolean() }),
	async ({ categoryId, hidden }) => {
		await structure.setCategoryHidden(categoryId, hidden);
	},
);

export const setGroupHidden = serverAction(
	z.object({ groupId: id, hidden: z.boolean() }),
	async ({ groupId, hidden }) => {
		await structure.setGroupHidden(groupId, hidden);
	},
);
