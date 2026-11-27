import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
	accounts,
	categories,
	category_group,
	transactions,
} from "@/lib/db/schema";

const uid = (n: number) => `seed-${n.toString().padStart(4, "0")}`;

function daysAgo(from: Date, days: number) {
	const d = new Date(from);
	d.setDate(d.getDate() - days);
	return d.toISOString().slice(0, 10);
}

export async function seedDevBridgeFixture() {
	const existing = await db.select({ id: accounts.id }).from(accounts).all();
	if (existing.length > 0) return;

	const now = new Date("2026-11-28T12:00:00Z");
	const accountRows = [
		{ id: uid(1), name: "Checking", account_type: "on_budget" as const },
		{ id: uid(2), name: "Savings", account_type: "on_budget" as const },
		{ id: uid(3), name: "Credit Card", account_type: "on_budget" as const },
	];
	for (const row of accountRows) {
		await db.insert(accounts).values(row).run();
	}

	const expenseGroupId = uid(10);
	await db
		.insert(category_group)
		.values({
			id: expenseGroupId,
			name: "Everyday",
			sort_order: 1,
			is_income: false,
		})
		.onConflictDoNothing()
		.run();

	const expenseCategories = [
		{ id: uid(20), name: "Groceries", group_id: expenseGroupId, sort_order: 1 },
		{ id: uid(21), name: "Rent", group_id: expenseGroupId, sort_order: 2 },
		{ id: uid(22), name: "Transport", group_id: expenseGroupId, sort_order: 3 },
		{ id: uid(23), name: "Dining", group_id: expenseGroupId, sort_order: 4 },
		{ id: uid(24), name: "Utilities", group_id: expenseGroupId, sort_order: 5 },
	];
	for (const row of expenseCategories) {
		await db.insert(categories).values(row).onConflictDoNothing().run();
	}

	let incomeCategoryId = uid(30);
	const incomeGroup = await db
		.select({ id: category_group.id })
		.from(category_group)
		.where(eq(category_group.is_income, true))
		.get();
	if (incomeGroup) {
		const existingIncome = await db
			.select({ id: categories.id })
			.from(categories)
			.where(eq(categories.group_id, incomeGroup.id))
			.get();
		if (existingIncome) {
			incomeCategoryId = existingIncome.id;
		} else {
			await db
				.insert(categories)
				.values({
					id: incomeCategoryId,
					name: "Salary",
					group_id: incomeGroup.id,
					sort_order: 1,
				})
				.onConflictDoNothing()
				.run();
		}
	} else {
		const incomeGroupId = uid(11);
		await db
			.insert(category_group)
			.values({
				id: incomeGroupId,
				name: "Income",
				sort_order: 9999,
				is_income: true,
			})
			.run();
		await db
			.insert(categories)
			.values({
				id: incomeCategoryId,
				name: "Salary",
				group_id: incomeGroupId,
				sort_order: 1,
			})
			.run();
	}

	const txRows: Array<typeof transactions.$inferInsert> = [];
	const expenseAmounts = [
		1250, 3499, 7800, 2200, 15000, 4500, 990, 5600, 3200, 8700,
	];
	for (let i = 0; i < 200; i++) {
		const dayOffset = Math.floor((i / 200) * 180); // 6 months
		const date = daysAgo(now, 180 - dayOffset);
		const account = accountRows[i % accountRows.length];
		const isIncome = i % 17 === 0;
		if (isIncome) {
			txRows.push({
				id: uid(1000 + i),
				account_id: account.id,
				category_id: incomeCategoryId,
				deposit: 250000 + (i % 5) * 10000,
				date,
				notes: `Income ${i}`,
				source: "manual",
				status: "cleared",
			});
		} else {
			const cat = expenseCategories[i % expenseCategories.length];
			txRows.push({
				id: uid(1000 + i),
				account_id: account.id,
				category_id: cat.id,
				payment: expenseAmounts[i % expenseAmounts.length],
				date,
				notes: `Expense ${i}`,
				source: "manual",
				status: "cleared",
			});
		}
	}

	for (const row of txRows) {
		await db.insert(transactions).values(row).run();
	}
}
