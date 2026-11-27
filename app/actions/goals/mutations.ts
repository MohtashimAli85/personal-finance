"use server";

import { z } from "zod";
import {
	createGoalRecord,
	deleteGoalRecord,
	setGoalAchieved,
	setGoalArchived,
	updateGoalRecord,
} from "@/lib/goal";
import { goalSchema } from "@/lib/goal-schema";
import { toCents } from "@/lib/money";
import { serverAction } from "@/lib/server-action";
import { id } from "@/lib/validation";

export const createGoal = serverAction(goalSchema, async (values) => {
	await createGoalRecord({
		name: values.name,
		targetAmount: toCents(values.targetAmount),
		targetMonth: values.targetMonth || null,
		categoryId: values.categoryId || null,
		notes: values.notes,
	});
	return { success: true, message: "Goal created." };
});

export const updateGoal = serverAction(
	goalSchema.extend({ id }),
	async ({ id, ...values }) => {
		await updateGoalRecord(id, {
			name: values.name,
			targetAmount: toCents(values.targetAmount),
			targetMonth: values.targetMonth ?? "",
			notes: values.notes ?? "",
		});
		return { success: true, message: "Goal updated." };
	},
);

const toggle = z.object({ id, on: z.boolean() });

export const archiveGoal = serverAction(toggle, async ({ id, on }) => {
	await setGoalArchived(id, on);
});

export const markGoalAchieved = serverAction(toggle, async ({ id, on }) => {
	await setGoalAchieved(id, on);
});

export const deleteGoal = serverAction(id, async (goalId) => {
	await deleteGoalRecord(goalId);
	return {
		success: true,
		message: "Goal deleted. Its budget category was kept.",
	};
});
