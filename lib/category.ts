import { subDays } from "date-fns";
import { and, asc, count, desc, eq, gte } from "drizzle-orm";
import { cache } from "react";
import { toDateKey } from "@/lib/date";
import { db, type Executor } from "@/lib/db";
import { categories, category_group, transactions } from "@/lib/db/schema";

const groupedSelect = {
	category_id: categories.id,
	category_name: categories.name,
	category_sort_order: categories.sort_order,
	group_id: category_group.id,
	group_name: category_group.name,
	group_sort_order: category_group.sort_order,
	group_is_income: category_group.is_income,
	category_hidden: categories.hidden,
	group_hidden: category_group.hidden,
	category_recurring_amount: categories.recurring_amount,
};

export const getGroupedCategories = cache(
	async (executor: Executor = db): Promise<GroupedCategory[]> => {
		const rows = await executor
			.select(groupedSelect)
			.from(category_group)
			.leftJoin(categories, eq(categories.group_id, category_group.id))
			.orderBy(
				asc(category_group.is_income),
				asc(category_group.sort_order),
				asc(category_group.name),
				asc(categories.sort_order),
				asc(categories.name),
			)
			.all();

		const groups = new Map<string, GroupedCategory>();

		for (const row of rows) {
			const groupId = row.group_id;
			if (!groups.has(groupId)) {
				groups.set(groupId, {
					id: groupId,
					name: row.group_name,
					sort_order: row.group_sort_order ?? 9998,
					is_income: row.group_is_income,
					hidden: row.group_hidden,
					categories: [],
				});
			}

			if (row.category_id != null) {
				const group = groups.get(groupId);
				if (!group) continue;
				group.categories.push({
					id: row.category_id,
					name: row.category_name ?? "",
					group_id: groupId,
					sort_order: row.category_sort_order ?? 0,
					hidden: row.category_hidden ?? false,
					recurring_amount: row.category_recurring_amount,
				});
			}
		}

		return Array.from(groups.values()).sort((a, b) => {
			const incomeA = a.is_income ? 1 : 0;
			const incomeB = b.is_income ? 1 : 0;
			if (incomeA !== incomeB) return incomeA - incomeB;
			return (a.sort_order ?? 9998) - (b.sort_order ?? 9998);
		});
	},
);

export const getFrequentCategoryIds = cache(
	async (limit: number, executor: Executor = db): Promise<string[]> => {
		const rows = await executor
			.select({ id: categories.id })
			.from(transactions)
			.innerJoin(categories, eq(categories.id, transactions.category_id))
			.innerJoin(category_group, eq(category_group.id, categories.group_id))
			.where(
				and(
					eq(category_group.is_income, false),
					gte(transactions.date, toDateKey(subDays(new Date(), 90))),
				),
			)
			.groupBy(categories.id)
			.orderBy(desc(count()))
			.limit(limit)
			.all();
		return rows.map((row) => row.id);
	},
);
