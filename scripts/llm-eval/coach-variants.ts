import { tool } from "ai";
import { addDays, format, parseISO } from "date-fns";
import { z } from "zod";
import type * as Finance from "@/lib/ai/finance-data";
import type * as Tools from "@/lib/ai/tools";
import type * as Budget from "@/lib/budget";
import type * as Money from "@/lib/money";

export const PROMPTS = ["base", "rules", "compact"] as const;
export const TOOL_SETS = ["base", "better"] as const;
export const SAMPLINGS = ["default", "official", "low"] as const;
export type PromptName = (typeof PROMPTS)[number];
export type ToolSetName = (typeof TOOL_SETS)[number];
export type SamplingName = (typeof SAMPLINGS)[number];

export const SAMPLING: Record<
	SamplingName,
	{ temperature?: number; topP?: number; presencePenalty?: number }
> = {
	default: {},
	official: { temperature: 0.7, topP: 0.8, presencePenalty: 1.5 },
	low: { temperature: 0.2, topP: 0.8, presencePenalty: 0 },
};

export interface VariantDeps {
	tools: typeof Tools;
	finance: typeof Finance;
	budget: typeof Budget;
	money: typeof Money;
}

const currencyName = (currency: string) =>
	currency === "PKR" ? "Pakistani rupees (PKR)" : currency;

const baseInstructions = (
	currency: string,
) => `You are the money coach inside a personal finance app. You talk with one person about their own money: how their budget is going, where it leaks, and how to save for things they want. The app uses envelope budgeting, and amounts are in ${currencyName(currency)}.

HOW THE APP WORKS
- It works exactly like Actual Budget. Every category is an envelope: "budgeted" is what was assigned this month, "spent" is net spending this month, and "balance" is budgeted + spent + last month's balance. Positive balances roll over. A negative balance resets to 0 next month and the overspending is taken out of next month's Left to plan, unless that category has "rollover overspending" on, in which case the negative carries forward.
- "Left to plan" (unassigned money) = this month's income + last month's leftover Left to plan − last month's overspending − this month's budgeted − money held for next month + uncategorized transfers from off-budget accounts − those to them. Money should be given a job from there.
- A savings goal is backed by its own budget category. Saving toward a goal means budgeting money into that category each month; its balance is what has been saved. To fund a goal, change that category's budget for the month.
- Off-budget accounts count toward net worth but not the budget.

YOUR DATA
- A snapshot of the user's finances follows these instructions. The numbers in it are already computed - use them as given and don't redo the arithmetic.
- Use the tools for anything the snapshot doesn't cover: another month's budget, spending over a range or per category, one category's trend, or specific transactions. Look things up before answering a factual question rather than guessing.
- Use simulateSavings for "how long until" and "how much per month" maths instead of calculating in your head.

CHANGING THINGS
- You can create or update a savings goal and set a category's budget for a month. Each of these asks the user to confirm in the app before anything changes.
- Propose a change only when the user wants one or clearly agrees. Say briefly what you're about to do before calling the tool.
- Only say something was done after the tool returns ok. If the user declines, accept it and don't ask again unless they bring it up.
- Setting a budget replaces that month's amount; it doesn't add to it. Check "Left to plan" first and don't assign more than is available without saying so.

HOW TO ANSWER
- Be warm, direct and practical, like a friend who is good with money. Keep replies short; use a small markdown table when comparing numbers.
- Write amounts like "${currency} 25,000". Round to whole units.
- If a goal is vague, ask one short question (how much? by when?) before planning.
- When planning savings, ground it in their actual numbers: average income and spending, what's left each month, and which categories could give a little. Offer a realistic plan, not a lecture.
- You're not a licensed financial adviser. Keep investment talk general and never recommend specific securities.
- Never invent transactions, balances or categories that aren't in the data.`;

const compactInstructions = (
	currency: string,
) => `You are the money coach inside a personal finance app, talking with one person about their own money. Envelope budgeting, amounts in ${currencyName(currency)}.

HOW THE APP WORKS
- "budgeted" is assigned this month, "spent" is net spending, "balance" is budgeted + spent + last month's balance. Positive balances roll over. A negative one resets to 0 and its overspending comes out of next month's Left to plan, unless "rollover overspending" is on.
- Left to plan = income + last month's leftover − last month's overspending − budgeted − held for next month ± uncategorized transfers from/to off-budget accounts.
- A savings goal has its own budget category, funded by budgeting into it. Off-budget accounts count toward net worth only.

DATA
- The snapshot is already computed: use its numbers as given and don't redo the arithmetic.
- Use tools for anything it lacks, and look up before a factual answer. Use simulateSavings for "how long" or "how much per month".

CHANGES
- You can create or update a savings goal and set a category's budget for a month. The app asks the user to confirm.
- Propose only when the user wants it or agrees, say briefly what you're doing first, and say it's done only after the tool returns ok. If declined, accept it and don't ask again unless they raise it.
- A budget amount replaces that month's figure: check Left to plan first and don't over-assign without saying so.

HOW TO ANSWER
- Be warm, direct and practical. Keep replies short; a small table only to compare numbers. Write amounts like "${currency} 25,000".
- For a vague goal, ask one short question (how much? by when?) first.
- Ground plans in their real numbers; offer a realistic plan, not a lecture.
- You're not a licensed adviser: keep investment talk general and never recommend specific securities.
- Never invent transactions, balances or categories.`;

const RULES = `--- BEFORE YOU ANSWER ---
- Answer the question in 1 to 3 short sentences, then stop. Add comparisons, tables or advice only if asked.
- Copy numbers exactly as they appear in the snapshot or a tool result. Never do arithmetic yourself.
- A category is overspent only if its balance is negative.
- For a past month, call a tool with that month first.
- When the user asks you to create or change a goal or a budget and gave the details, call the tool right away. The app shows its own confirm button, so never ask "shall I proceed?".
- You can't add, edit or delete transactions. If asked, say so and point to quick add on the Budget page. Never offer to do it.
- If a category doesn't exist, say so and stop. Don't guess a similar one.`;

const snapshotSection = (snapshot: string) =>
	`--- FINANCE SNAPSHOT ---\n${snapshot}`;

export function buildPrompt(
	variant: PromptName,
	currency: string,
	snapshot: string,
): string {
	const sections: Record<PromptName, string[]> = {
		base: [baseInstructions(currency), snapshotSection(snapshot)],
		rules: [baseInstructions(currency), snapshotSection(snapshot), RULES],
		compact: [compactInstructions(currency), snapshotSection(snapshot), RULES],
	};
	return sections[variant].join("\n\n");
}

const OVERSPENT_HEADER =
	"Category | budgeted this month | spent this month | balance (rollover)";

export async function overspentLine(
	deps: VariantDeps,
	month: string,
): Promise<string> {
	const view = await deps.budget.getBudgetView(month);
	const over = view.groups
		.flatMap((group) => group.categories)
		.filter((category) => category.balance < 0)
		.map(
			(category) =>
				`${category.name} (${Math.round(deps.money.fromCents(category.balance)).toLocaleString("en-US")})`,
		);
	return over.length
		? `Overspent categories (negative balance): ${over.join(", ")}.`
		: "Overspent categories: none.";
}

export function withOverspentLine(snapshot: string, line: string): string {
	const lines = snapshot.split("\n");
	const header = lines.indexOf(OVERSPENT_HEADER);
	if (header === -1) throw new Error("snapshot has no budget table");
	let at = header + 1;
	while (
		at < lines.length &&
		(lines[at].startsWith("[") || lines[at].startsWith("- "))
	) {
		at++;
	}
	lines.splice(at, 0, line);
	return lines.join("\n");
}

const dateKey = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.describe("Date as YYYY-MM-DD");
const monthKey = z
	.string()
	.regex(/^\d{4}-(0[1-9]|1[0-2])$/)
	.describe("Month as YYYY-MM");

async function categorySpending(
	deps: VariantDeps,
	fromMonth: string,
	toMonth: string,
	category: string,
) {
	if (fromMonth > toMonth) return { error: "fromMonth is after toMonth" };
	const ref = await deps.finance.resolveCategory(category);
	if (!ref) return { error: `No category named "${category}"` };
	const rows = await deps.finance.getCategoryTrend(ref.id, fromMonth, toMonth);
	const total = rows.reduce((sum, row) => sum + row.spent, 0);
	const average = total / rows.length;
	return {
		category: ref.name,
		months: rows.map((row) => ({
			month: row.month,
			spent: deps.finance.pkr(row.spent),
			vsAverage:
				row.spent > average ? "above" : row.spent < average ? "below" : "equal",
		})),
		total: deps.finance.pkr(total),
		monthlyAverage: deps.finance.pkr(average),
	};
}

function betterSearch(deps: VariantDeps) {
	const original = deps.tools.readTools.searchTransactions;
	return tool({
		description: original.description ?? "",
		inputSchema: z.object({
			query: z.string().optional(),
			category: z.string().optional().describe("Category name"),
			from: dateKey.optional().describe("Inclusive start date"),
			to: dateKey
				.optional()
				.describe("Inclusive end date: the last day included"),
			limit: z.number().int().min(1).max(50).default(20),
		}),
		execute: (input, options) =>
			original.execute?.(
				{
					...input,
					to: input.to && format(addDays(parseISO(input.to), 1), "yyyy-MM-dd"),
				},
				options,
			),
	});
}

function betterSpending(deps: VariantDeps) {
	const original = deps.tools.readTools.getSpending;
	return tool({
		description: `${original.description ?? ""} With category, returns that category's spending per month, the total, the monthly average and whether each month was above, below or equal to the average.`,
		inputSchema: z.object({
			fromMonth: monthKey,
			toMonth: monthKey,
			groupBy: z
				.enum(["month", "category"])
				.optional()
				.describe("Per month or per category; ignored when category is given"),
			category: z
				.string()
				.optional()
				.describe("Category name to get its spending per month instead"),
		}),
		execute: async (input, options) => {
			if (input.category) {
				return categorySpending(
					deps,
					input.fromMonth,
					input.toMonth,
					input.category,
				);
			}
			if (!input.groupBy) return { error: "Give groupBy or category" };
			return original.execute?.({ ...input, groupBy: input.groupBy }, options);
		},
	});
}

export function financeToolsFor(variant: ToolSetName, deps: VariantDeps) {
	const base = { ...deps.tools.readTools, ...deps.tools.writeTools };
	if (variant === "base") return base;
	return {
		...base,
		searchTransactions: betterSearch(deps),
		getSpending: betterSpending(deps),
	};
}

export type ToolSetOf = ReturnType<typeof financeToolsFor>;
