import { and, asc, eq, sql } from "drizzle-orm";
import { getCategoryGoalName, isCategoryInUse } from "@/lib/budget";
import { inheritedCarryover } from "@/lib/budget-mutations";
import { db, type Executor, withTransaction } from "@/lib/db";
import {
	categories,
	category_group,
	monthly_budgets,
	transactions,
} from "@/lib/db/schema";
import { UserError } from "@/lib/user-error";

async function withUniqueName<T>(label: string, write: () => Promise<T>) {
	try {
		return await write();
	} catch (error) {
		if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
			throw new UserError(`A ${label} with this name already exists.`);
		}
		throw error;
	}
}

const resequenceExpenseGroups = async (executor: Executor) => {
	const groups = await executor
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, false))
		.orderBy(asc(category_group.sort_order), asc(category_group.id))
		.all();
	for (const [index, group] of groups.entries()) {
		await executor
			.update(category_group)
			.set({ sort_order: index + 1 })
			.where(eq(category_group.id, group.id))
			.run();
	}
	await executor
		.update(category_group)
		.set({ sort_order: 9999 })
		.where(eq(category_group.is_income, true))
		.run();
};

const requireExpenseGroup = async (groupId: string, executor: Executor) => {
	const group = await executor
		.select({ id: category_group.id, is_income: category_group.is_income })
		.from(category_group)
		.where(eq(category_group.id, groupId))
		.get();
	if (!group) throw new UserError("Category group not found.");
	if (group.is_income) {
		throw new UserError("The income group can't be changed.");
	}
	return group;
};

const requireExpenseCategory = async (
	categoryId: string,
	executor: Executor,
) => {
	const category = await executor
		.select({ id: categories.id, is_income: category_group.is_income })
		.from(categories)
		.leftJoin(category_group, eq(categories.group_id, category_group.id))
		.where(eq(categories.id, categoryId))
		.get();
	if (!category) throw new UserError("Category not found.");
	if (category.is_income) {
		throw new UserError("Pick an expense category to transfer to");
	}
	return category;
};

const mergeCategoryInto = async (
	fromId: string,
	toId: string,
	executor: Executor,
) => {
	await executor
		.update(transactions)
		.set({ category_id: toId })
		.where(eq(transactions.category_id, fromId))
		.run();
	const rows = await executor
		.select({
			month: monthly_budgets.month,
			amount: monthly_budgets.amount,
			carryover: monthly_budgets.carryover,
		})
		.from(monthly_budgets)
		.where(eq(monthly_budgets.category_id, fromId))
		.orderBy(asc(monthly_budgets.month))
		.all();
	for (const { month, amount, carryover } of rows) {
		if (amount === 0 && !carryover) continue;
		await executor
			.insert(monthly_budgets)
			.values({
				category_id: toId,
				month,
				amount,
				carryover:
					carryover || (await inheritedCarryover(toId, month, executor)),
			})
			.onConflictDoUpdate({
				target: [monthly_budgets.category_id, monthly_budgets.month],
				set: { amount: sql`${monthly_budgets.amount} + ${amount}` },
			})
			.run();
	}
};

export async function insertBudgetGroup(executor: Executor, name: string) {
	const id = crypto.randomUUID();
	await executor
		.insert(category_group)
		.values({
			id,
			name,
			sort_order: Number.MAX_SAFE_INTEGER,
			is_income: false,
		})
		.run();
	await resequenceExpenseGroups(executor);
	return id;
}

export async function createBudgetGroup(name: string) {
	await withUniqueName("group", () =>
		withTransaction((tx) => insertBudgetGroup(tx, name)),
	);
}

export async function renameBudgetGroup(groupId: string, name: string) {
	await withTransaction(async (tx) => {
		const group = await requireExpenseGroup(groupId, tx);
		await withUniqueName("group", async () => {
			await tx
				.update(category_group)
				.set({ name })
				.where(eq(category_group.id, group.id))
				.run();
		});
	});
}

export async function deleteBudgetGroup(groupId: string) {
	await withTransaction(async (tx) => {
		const group = await requireExpenseGroup(groupId, tx);
		const count = await tx
			.select({ count: sql<number>`count(*)` })
			.from(categories)
			.where(eq(categories.group_id, group.id))
			.get();
		if ((count?.count ?? 0) > 0) {
			throw new UserError(
				"Move or delete categories before deleting this group",
			);
		}
		await tx
			.delete(category_group)
			.where(eq(category_group.id, group.id))
			.run();
		await resequenceExpenseGroups(tx);
	});
}

export async function reorderBudgetGroups(groupIds: string[]) {
	await withTransaction(async (tx) => {
		for (const [index, groupId] of groupIds.entries()) {
			await tx
				.update(category_group)
				.set({ sort_order: index + 1 })
				.where(
					and(
						eq(category_group.id, groupId),
						eq(category_group.is_income, false),
					),
				)
				.run();
		}
		await resequenceExpenseGroups(tx);
	});
}

const nextCategorySort = async (executor: Executor, groupId: string) => {
	const maxSort = await executor
		.select({
			max_sort: sql<number>`coalesce(max(${categories.sort_order}), 0)`,
		})
		.from(categories)
		.where(eq(categories.group_id, groupId))
		.get();
	return (maxSort?.max_sort || 0) + 1;
};

export async function insertBudgetCategory(
	executor: Executor,
	groupId: string,
	name: string,
) {
	const id = crypto.randomUUID();
	await executor
		.insert(categories)
		.values({
			id,
			name,
			group_id: groupId,
			sort_order: await nextCategorySort(executor, groupId),
		})
		.run();
	return id;
}

export async function createBudgetCategory(groupId: string, name: string) {
	return await withTransaction(async (tx) => {
		const group = await requireExpenseGroup(groupId, tx);
		return await withUniqueName("category", () =>
			insertBudgetCategory(tx, group.id, name),
		);
	});
}

export async function moveBudgetCategory(categoryId: string, groupId: string) {
	await withTransaction(async (tx) => {
		const category = await tx
			.select({ id: categories.id, group_id: categories.group_id })
			.from(categories)
			.where(eq(categories.id, categoryId))
			.get();
		if (!category) throw new UserError("Category not found.");
		if (category.group_id) await requireExpenseGroup(category.group_id, tx);
		const group = await requireExpenseGroup(groupId, tx);
		if (category.group_id === group.id) return;
		await tx
			.update(categories)
			.set({
				group_id: group.id,
				sort_order: await nextCategorySort(tx, group.id),
			})
			.where(eq(categories.id, category.id))
			.run();
	});
}

export async function renameBudgetCategory(categoryId: string, name: string) {
	await withUniqueName("category", async () => {
		const updated = await db
			.update(categories)
			.set({ name })
			.where(eq(categories.id, categoryId))
			.returning({ id: categories.id })
			.get();
		if (!updated) throw new UserError("Category not found.");
	});
}

/** Like Actual, a category with transactions or budgeted money hands both to
 * `transferToId` before it's deleted, so balances and To Budget don't change.
 * Rollover flags move too, except in months where the target already has its
 * own row. A category linked to a goal can't be deleted. */
export async function deleteBudgetCategory(
	categoryId: string,
	transferToId: string | null,
) {
	if (transferToId === categoryId) {
		throw new UserError("Pick a different category to transfer to");
	}
	await withTransaction(async (tx) => {
		const category = await tx
			.select({ id: categories.id })
			.from(categories)
			.where(eq(categories.id, categoryId))
			.get();
		if (!category) return;
		const goalName = await getCategoryGoalName(category.id, tx);
		if (goalName) {
			throw new UserError(
				`This category is linked to the goal "${goalName}". Delete the goal first.`,
			);
		}
		if (!transferToId) {
			if (await isCategoryInUse(category.id, tx)) {
				throw new UserError(
					"Pick a category to transfer this category's money to",
				);
			}
		} else {
			await requireExpenseCategory(transferToId, tx);
			await mergeCategoryInto(category.id, transferToId, tx);
		}
		await tx.delete(categories).where(eq(categories.id, category.id)).run();
	});
}

export async function setCategoryHidden(categoryId: string, hidden: boolean) {
	const updated = await db
		.update(categories)
		.set({ hidden })
		.where(eq(categories.id, categoryId))
		.returning({ id: categories.id })
		.get();
	if (!updated) throw new UserError("Category not found.");
}

export async function setGroupHidden(groupId: string, hidden: boolean) {
	await withTransaction(async (tx) => {
		await requireExpenseGroup(groupId, tx);
		await tx
			.update(category_group)
			.set({ hidden })
			.where(eq(category_group.id, groupId))
			.run();
	});
}
