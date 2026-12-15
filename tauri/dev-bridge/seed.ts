import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
	accounts,
	app_settings,
	bank_sender_configs,
	budget_months,
	categories,
	category_group,
	gmail_messages,
	goals,
	monthly_budgets,
	rejected_bank_imports,
	transactions,
} from "@/lib/db/schema";
import { SEED_NOW } from "./seed-date";

const uid = (n: number) => `seed-${n.toString().padStart(4, "0")}`;

function daysAgo(from: Date, days: number) {
	const d = new Date(from);
	d.setDate(d.getDate() - days);
	return d.toISOString().slice(0, 10);
}

export async function seedDevBridgeFixture() {
	const existing = await db.select({ id: accounts.id }).from(accounts).all();
	if (existing.length > 0) return;

	const now = new Date(SEED_NOW);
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
		{
			id: uid(20),
			name: "Groceries",
			group_id: expenseGroupId,
			sort_order: 1,
			recurring_amount: 50000,
		},
		{
			id: uid(21),
			name: "Rent",
			group_id: expenseGroupId,
			sort_order: 2,
			recurring_amount: 150000,
		},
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
		const dayOffset = Math.floor((i / 200) * 180);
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

	const budgetMonths = ["2026-09", "2026-10", "2026-11"];
	const budgetRows = [
		{ category_id: uid(20), amounts: [45000, 48000, 50000] },
		{ category_id: uid(21), amounts: [150000, 150000, 150000] },
		{ category_id: uid(22), amounts: [10000, 10000, 12000] },
		{ category_id: uid(23), amounts: [8000, 9000, 10000] },
		{ category_id: uid(24), amounts: [15000, 15000, 15000] },
	];
	for (const row of budgetRows) {
		for (let i = 0; i < budgetMonths.length; i++) {
			await db
				.insert(monthly_budgets)
				.values({
					category_id: row.category_id,
					month: budgetMonths[i],
					amount: row.amounts[i],
					carryover: false,
				})
				.run();
		}
	}

	await db
		.insert(budget_months)
		.values({ month: "2026-11", buffered: 0, recurring_filled: true })
		.onConflictDoNothing()
		.run();

	const savingsGroupId = uid(12);
	await db
		.insert(category_group)
		.values({
			id: savingsGroupId,
			name: "Savings Goals",
			sort_order: 2,
			is_income: false,
		})
		.onConflictDoNothing()
		.run();
	await db
		.insert(categories)
		.values({
			id: uid(40),
			name: "Emergency Fund",
			group_id: savingsGroupId,
			sort_order: 1,
		})
		.onConflictDoNothing()
		.run();
	for (let i = 0; i < budgetMonths.length; i++) {
		await db
			.insert(monthly_budgets)
			.values({
				category_id: uid(40),
				month: budgetMonths[i],
				amount: [20000, 20000, 25000][i],
				carryover: false,
			})
			.run();
	}
	await db
		.insert(goals)
		.values({
			id: uid(50),
			name: "Emergency Fund",
			target_amount: 500000,
			target_month: "2027-06",
			category_id: uid(40),
			notes: "Three months of expenses",
		})
		.run();

	await seedBankTransactions();
}

function hashEmailId(emailId: string) {
	return createHash("sha256").update(emailId).digest("hex");
}

async function seedBankTransactions() {
	const { parseBankEmail } = await import("@/lib/bank-email-parse");

	await db
		.insert(app_settings)
		.values([
			{ key: "mail_email", value: "you@example.com" },
			{
				key: "onboarding_completed_at",
				value: "2026-01-01T00:00:00.000Z",
			},
		])
		.onConflictDoNothing()
		.run();

	const senderConfigs = [
		{
			id: uid(200),
			sender_email: "alerts@hbl.example",
			account_name: "Checking",
			account_id: uid(1),
			enabled: true,
			created_at: "2026-11-01T00:00:00.000Z",
		},
		{
			id: uid(201),
			sender_email: "notify@meezan.example",
			account_name: "Savings",
			account_id: uid(2),
			enabled: true,
			created_at: "2026-11-01T00:00:00.000Z",
		},
	];
	for (const config of senderConfigs) {
		await db.insert(bank_sender_configs).values(config).run();
	}

	const parsedEmails = [
		{
			id: uid(300),
			from: "HBL Alerts <alerts@hbl.example>",
			subject: "Transaction alert",
			body: "Dear Customer, PKR 1,250.00 is Debited from your account xxx1234 with the following details: Merchant Name : CARREFOUR MALL Branch : MAIN BR Transaction Date : 15-Nov-2026 Transaction Time : 14:20",
			date: "Sat, 15 Nov 2026 14:20:00 +0500",
			internalDate: String(Date.parse("2026-11-15T09:20:00Z")),
			accountId: uid(1),
			status: "pending" as const,
			categoryId: uid(20),
		},
		{
			id: uid(301),
			from: "HBL Alerts <alerts@hbl.example>",
			subject: "Transaction alert",
			body: "Dear Customer, PKR 3,500.00 sent from your account xxx1234 with the following details: Beneficiary Account Title: : AHMED KHAN Branch : MAIN BR Transaction Date : 18-Nov-2026 Transaction Time : 10:05",
			date: "Tue, 18 Nov 2026 10:05:00 +0500",
			internalDate: String(Date.parse("2026-11-18T05:05:00Z")),
			accountId: uid(1),
			status: "pending" as const,
			categoryId: null,
		},
		{
			id: uid(302),
			from: "Meezan Alerts <notify@meezan.example>",
			subject: "Account credited",
			body: "Your account has been credited with Rs. 85,000.00 on 05/11/2026. Narration: SALARY NOVEMBER",
			date: "Thu, 05 Nov 2026 09:00:00 +0500",
			internalDate: String(Date.parse("2026-11-05T04:00:00Z")),
			accountId: uid(2),
			status: "pending" as const,
			categoryId: null,
		},
		{
			id: uid(303),
			from: "HBL Alerts <alerts@hbl.example>",
			subject: "Transaction alert",
			body: "Dear Customer, PKR 640.00 sent from your account xxx1234 with the following details: Beneficiary Account Title: : K.SPORTS Branch : MAIN BR Transaction Date : 10-Nov-2026 Transaction Time : 17:47",
			date: "Tue, 10 Nov 2026 17:47:00 +0500",
			internalDate: String(Date.parse("2026-11-10T12:47:00Z")),
			accountId: uid(1),
			status: "cleared" as const,
			categoryId: uid(20),
		},
		{
			id: uid(304),
			from: "Meezan Alerts <notify@meezan.example>",
			subject: "Transaction alert",
			body: "Dear Customer, PKR 2,500.00 is Debited from your account xxx5678 with the following details: Merchant Name : DARAZ.PK Branch : MAIN BR Transaction Date : 20-Nov-2026 Transaction Time : 09:30",
			date: "Fri, 20 Nov 2026 09:30:00 +0500",
			internalDate: String(Date.parse("2026-11-20T04:30:00Z")),
			accountId: uid(2),
			status: "pending" as const,
			categoryId: null,
		},
	];

	for (const email of parsedEmails) {
		await db
			.insert(gmail_messages)
			.values({
				id: email.id,
				from: email.from,
				subject: email.subject,
				date: email.date,
				internal_date: email.internalDate,
				snippet: email.body.slice(0, 200),
				body_text: email.body,
				received_at: "2026-11-20T00:00:00.000Z",
				processed: true,
			})
			.run();

		const parsed = parseBankEmail({
			from: email.from,
			subject: email.subject,
			body: email.body,
			receivedAt: email.date,
		}).transaction;
		if (!parsed) continue;

		const cents = Math.round(parsed.amount * 100);
		await db
			.insert(transactions)
			.values({
				id: uid(400 + parsedEmails.indexOf(email)),
				account_id: email.accountId,
				category_id: email.categoryId,
				payment: parsed.type === "expense" ? cents : null,
				deposit: parsed.type === "income" ? cents : null,
				date: parsed.date.slice(0, 10),
				notes: parsed.description,
				source: "email",
				external_hash: hashEmailId(email.id),
				status: email.status,
			})
			.run();
	}

	const rejectedEmail = {
		id: uid(310),
		from: "HBL Alerts <alerts@hbl.example>",
		subject: "Transaction alert",
		body: "Dear Customer, PKR 2,000.00 is Debited from your account xxx1234 with the following details: Merchant Name : REJECTED STORE Branch : MAIN BR Transaction Date : 12-Nov-2026 Transaction Time : 12:00",
		date: "Thu, 12 Nov 2026 12:00:00 +0500",
		internalDate: String(Date.parse("2026-11-12T07:00:00Z")),
	};
	await db
		.insert(gmail_messages)
		.values({
			id: rejectedEmail.id,
			from: rejectedEmail.from,
			subject: rejectedEmail.subject,
			date: rejectedEmail.date,
			internal_date: rejectedEmail.internalDate,
			snippet: rejectedEmail.body.slice(0, 200),
			body_text: rejectedEmail.body,
			received_at: "2026-11-20T00:00:00.000Z",
			processed: true,
		})
		.run();
	await db
		.insert(rejected_bank_imports)
		.values({ external_hash: hashEmailId(rejectedEmail.id) })
		.run();

	const unparsedEmails = [
		{
			id: uid(320),
			from: "HBL Alerts <alerts@hbl.example>",
			subject: "Transaction alert",
			body: "Dear Customer, PKR 4,200.00 debited from your account xxx1234 at UNKNOWN MERCHANT. Ref ABC123.",
			date: null as string | null,
			internalDate: String(Date.parse("2026-11-20T03:00:00Z")),
		},
		{
			id: uid(321),
			from: "Meezan Alerts <notify@meezan.example>",
			subject: "Card transaction",
			body: "Dear Customer, PKR 999.00 was charged to your card ending 5678 at SOME SHOP.",
			date: null as string | null,
			internalDate: String(Date.parse("2026-11-21T03:00:00Z")),
		},
	];
	for (const email of unparsedEmails) {
		await db
			.insert(gmail_messages)
			.values({
				id: email.id,
				from: email.from,
				subject: email.subject,
				date: email.date,
				internal_date: email.internalDate,
				snippet: email.body.slice(0, 200),
				body_text: email.body,
				received_at: "2026-11-21T00:00:00.000Z",
				processed: true,
			})
			.run();
	}
}
