import { invoke } from "@tauri-apps/api/core";
import { eq } from "drizzle-orm";
import { getMonthKey, parseMonthKey, prevMonthKey } from "@/lib/date";
import { db, type Executor, withTransaction } from "@/lib/db";
import {
	accounts,
	categories,
	category_group,
	goals,
	monthly_budgets,
	transactions,
} from "@/lib/db/schema";
import { SAVINGS_GROUP_NAME } from "@/lib/goal";
import { toCents } from "@/lib/money";
import { storeOnboarding } from "@/lib/settings";

const SEEDED_KEY = "pf-dev-sample-seeded";
const GROUPS = ["Housing", "Food", "Transport", "Lifestyle"];

const EXPENSES = [
	{
		group: "Housing",
		name: "Rent",
		budget: 55_000,
		spend: [55_000, 55_000, 55_000, 55_000],
		note: "House rent",
	},
	{
		group: "Housing",
		name: "Electricity",
		budget: 8_000,
		spend: [7_200, 8_500, 7_900, 8_100],
		note: "Electricity bill",
	},
	{
		group: "Housing",
		name: "Internet",
		budget: 3_000,
		spend: [3_000, 3_000, 3_000, 3_000],
		note: "Home internet",
	},
	{
		group: "Housing",
		name: "Household Help",
		budget: 8_000,
		spend: [6_500, 7_000, 2_500, 3_000],
		note: "Helper's monthly wages",
	},
	{
		group: "Food",
		name: "Groceries",
		budget: 36_000,
		spend: [22_000, 27_000, 31_000, 35_000],
		note: "Weekly grocery shop",
	},
	{
		group: "Food",
		name: "Eating Out",
		budget: 6_000,
		spend: [5_000, 6_500, 5_500, 14_500],
		note: "Dinner out",
	},
	{
		group: "Transport",
		name: "Fuel",
		budget: 12_000,
		spend: [10_500, 11_000, 11_800, 11_500],
		note: "Petrol",
	},
	{
		group: "Transport",
		name: "Ride Hailing",
		budget: 5_000,
		spend: [4_000, 4_500, 3_800, 4_200],
		note: "Rides to the office",
	},
	{
		group: "Lifestyle",
		name: "Clothing",
		budget: 4_000,
		spend: [0, 3_500, 0, 2_000],
		note: "Shoes and shirts",
	},
	{
		group: "Lifestyle",
		name: "Subscriptions",
		budget: 2_500,
		spend: [2_500, 2_500, 2_500, 2_500],
		note: "Streaming and cloud storage",
	},
	{
		group: "Lifestyle",
		name: "Medicine",
		budget: 3_000,
		spend: [1_800, 0, 2_600, 1_200],
		note: "Pharmacy",
	},
];

const isTauriDev = () =>
	!import.meta.env.VITE_DEV_BRIDGE_URL && "__TAURI_INTERNALS__" in window;

const dayOf = (index: number, i: number) =>
	String(2 + ((index * 5 + i * 3) % 12)).padStart(2, "0");

const insertTransaction = (
	tx: Executor,
	values: Omit<typeof transactions.$inferInsert, "id">,
) =>
	tx
		.insert(transactions)
		.values({ id: crypto.randomUUID(), ...values })
		.run();

async function writeSampleData() {
	const month = getMonthKey();
	const m1 = prevMonthKey(month);
	const m2 = prevMonthKey(m1);
	const m3 = prevMonthKey(m2);
	const months = [m3, m2, m1, month];
	const target = parseMonthKey(month);
	target.setMonth(target.getMonth() + 8);
	const targetMonth = getMonthKey(target);

	await withTransaction(async (tx) => {
		const mainId = crypto.randomUUID();
		await tx
			.insert(accounts)
			.values([
				{ id: mainId, name: "Main Account", account_type: "on_budget" },
				{
					id: crypto.randomUUID(),
					name: "Savings Account",
					account_type: "on_budget",
				},
			])
			.run();

		const income = await tx
			.select({ id: category_group.id })
			.from(category_group)
			.where(eq(category_group.is_income, true))
			.get();
		if (!income) throw new Error("bootstrap created no income group");
		const salaryId = crypto.randomUUID();
		await tx
			.insert(categories)
			.values({ id: salaryId, name: "Salary", group_id: income.id })
			.run();
		for (const m of months) {
			await insertTransaction(tx, {
				account_id: mainId,
				category_id: salaryId,
				date: `${m}-01`,
				deposit: toCents(150_000),
				notes: "Salary",
			});
		}

		const groupIds: Record<string, string> = Object.fromEntries(
			GROUPS.map((name) => [name, crypto.randomUUID()]),
		);
		for (const [index, name] of GROUPS.entries()) {
			await tx
				.insert(category_group)
				.values({
					id: groupIds[name],
					name,
					sort_order: index + 1,
					is_income: false,
				})
				.run();
		}

		const categoryIds: Record<string, string> = {};
		for (const [index, row] of EXPENSES.entries()) {
			const categoryId = crypto.randomUUID();
			categoryIds[row.name] = categoryId;
			await tx
				.insert(categories)
				.values({
					id: categoryId,
					name: row.name,
					group_id: groupIds[row.group],
					sort_order: index + 1,
				})
				.run();
			for (const m of months) {
				await tx
					.insert(monthly_budgets)
					.values({
						category_id: categoryId,
						month: m,
						amount: toCents(row.budget),
					})
					.run();
			}
			for (const [i, pkr] of row.spend.entries()) {
				if (!pkr) continue;
				await insertTransaction(tx, {
					account_id: mainId,
					category_id: categoryId,
					date: `${months[i]}-${dayOf(index, i)}`,
					payment: toCents(pkr),
					notes: row.note,
				});
			}
		}
		await insertTransaction(tx, {
			account_id: mainId,
			category_id: categoryIds["Household Help"],
			date: `${m1}-14`,
			payment: toCents(4_750),
			notes: "Monthly cleaning and cooking",
		});

		const savingsGroupId = crypto.randomUUID();
		const goalCategoryId = crypto.randomUUID();
		await tx
			.insert(category_group)
			.values({
				id: savingsGroupId,
				name: SAVINGS_GROUP_NAME,
				sort_order: GROUPS.length + 1,
				is_income: false,
			})
			.run();
		await tx
			.insert(categories)
			.values({
				id: goalCategoryId,
				name: "Emergency fund",
				group_id: savingsGroupId,
				sort_order: 1,
			})
			.run();
		await tx
			.insert(goals)
			.values({
				id: crypto.randomUUID(),
				name: "Emergency fund",
				target_amount: toCents(600_000),
				target_month: targetMonth,
				category_id: goalCategoryId,
			})
			.run();
		await tx
			.insert(monthly_budgets)
			.values({
				category_id: goalCategoryId,
				month,
				amount: toCents(10_000),
			})
			.run();
	});
	await storeOnboarding({ region: "pk", currency: "PKR" });
}

async function hasAccounts() {
	const rows = await db
		.select({ id: accounts.id })
		.from(accounts)
		.limit(1)
		.all();
	return rows.length > 0;
}

export async function seedDevSampleData() {
	if (!isTauriDev() || localStorage.getItem(SEEDED_KEY)) return;
	try {
		const allowed = await invoke<boolean>("dev_sample_data_allowed").catch(
			() => false,
		);
		if (!allowed) return;
		if (!(await hasAccounts())) await writeSampleData();
		localStorage.setItem(SEEDED_KEY, "1");
	} catch (error) {
		console.error("Dev sample data was not written", error);
	}
}
