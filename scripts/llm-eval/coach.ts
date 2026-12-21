/**
 * Runs the AI coach's real system prompt and tools against a local Ollama model.
 *   pnpm tsx --conditions=react-server scripts/llm-eval/coach.ts --model=qwen2.5:0.5b --runs=1
 *   options: --model=<name>[,<name>...] (repeatable), --think=off, --runs=<n> (default 2),
 *            --sampling=default|official|low, --prompt=base|rules|compact, --tools=base|better,
 *            --set=dev|holdout|all (default dev), --prewarm, --out=<dir> (raw JSON per run),
 *            --rescore=<raw json> (rescore a saved run without a model)
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createOpenAI } from "@ai-sdk/openai";
import { convertToModelMessages, isStepCount, streamText } from "ai";
import { format } from "date-fns";
import { eq } from "drizzle-orm";
import type { CoachUIMessage } from "../../lib/ai/message-types";
import { createTestDb } from "../../test/db-test-utils";
import { buildCases } from "./coach-cases";
import {
	type Amount,
	type Attempt,
	amountsIn,
	type Case,
	claimsDone,
	type Facts,
	fmt,
	knownAmounts,
	type Outcome,
	type Part,
	type Verdict,
} from "./coach-checks";
import {
	buildPrompt,
	financeToolsFor,
	overspentLine,
	PROMPTS,
	SAMPLING,
	SAMPLINGS,
	type SamplingName,
	TOOL_SETS,
	type ToolSetName,
	type ToolSetOf,
	type VariantDeps,
	withOverspentLine,
} from "./coach-variants";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
type ChatModel = ReturnType<ReturnType<typeof createOpenAI>["chat"]>;
type App = Awaited<ReturnType<typeof loadApp>>;

interface Options {
	models: string[];
	thinkOff: boolean;
	runs: number;
	out?: string;
	rescore?: string;
	sampling: SamplingName;
	prompt: (typeof PROMPTS)[number];
	tools: ToolSetName;
	set: "dev" | "holdout" | "all";
	prewarm: boolean;
}
interface Scope {
	systemPrompt: string;
	writeNames: string[];
	toolNames: string[];
}
interface Scored extends Verdict {
	flags: string[];
}
interface Run extends Scored {
	case: string;
	set: string;
	run: number;
	kind: "first" | "repeat";
	prompts: string[];
	turns: Attempt[];
	dbChanged: boolean;
	prewarm?: {
		totalSec: number;
		sent?: Record<string, unknown>;
		error?: string;
	};
	firstTextSec?: number;
	totalSec: number;
	outputTokens?: number;
	promptTokens?: number;
}
interface Env {
	app: App;
	model: ChatModel;
	bodies: Record<string, unknown>[];
	systemPrompt: string;
	tools: ToolSetOf;
	sampling: (typeof SAMPLING)[SamplingName];
}

const OLLAMA_URL = "http://localhost:11434/v1";
const TIMEOUT_MS = 180_000;
const WARMUP_PROMPT = "How is my budget doing this month?";
const SENT_KEYS = [
	"temperature",
	"top_p",
	"presence_penalty",
	"reasoning_effort",
	"max_tokens",
	"max_completion_tokens",
];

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
	{
		group: "Lifestyle",
		name: "Gifts",
		budget: 2_000,
		spend: [1_500, 0, 2_000, 0],
		note: "Gifts for relatives",
	},
];

const median = (values: number[]) => {
	if (!values.length) return undefined;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const seconds = (value: number | undefined) =>
	value === undefined ? "-" : value.toFixed(1);
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const describe = (error: unknown) =>
	error instanceof Error ? error.message : String(error);

function lastValue(argv: string[], name: string) {
	return argv
		.filter((arg) => arg.startsWith(`--${name}=`))
		.map((arg) => arg.slice(name.length + 3))
		.at(-1);
}

function choice<T extends string>(
	argv: string[],
	name: string,
	allowed: readonly T[],
	fallback: T,
): T {
	const value = lastValue(argv, name) ?? fallback;
	if (!(allowed as readonly string[]).includes(value)) {
		throw new Error(`--${name} must be one of ${allowed.join(", ")}`);
	}
	return value as T;
}

function parseOptions(argv: string[]): Options {
	const values = (name: string) =>
		argv
			.filter((arg) => arg.startsWith(`--${name}=`))
			.map((arg) => arg.slice(name.length + 3));
	const unknown = argv.filter(
		(arg) =>
			!/^--(model|think|runs|out|sampling|prompt|tools|set|rescore)=/.test(
				arg,
			) && arg !== "--prewarm",
	);
	if (unknown.length)
		throw new Error(`Unknown arguments: ${unknown.join(" ")}`);
	const rescore = lastValue(argv, "rescore");
	const models = values("model")
		.flatMap((value) => value.split(","))
		.map((name) => name.trim())
		.filter(Boolean);
	if (!models.length && !rescore) throw new Error("Pass --model=<name>");
	const think = values("think");
	if (think.some((value) => value !== "off")) {
		throw new Error("--think only accepts off");
	}
	const runs = Number(lastValue(argv, "runs") ?? 2);
	if (!Number.isInteger(runs) || runs < 1) {
		throw new Error("--runs must be a whole number of at least 1");
	}
	return {
		models,
		thinkOff: think.length > 0,
		runs,
		out: lastValue(argv, "out"),
		rescore,
		sampling: choice(argv, "sampling", SAMPLINGS, "default"),
		prompt: choice(argv, "prompt", PROMPTS, "base"),
		tools: choice(argv, "tools", TOOL_SETS, "base"),
		set: choice(argv, "set", ["dev", "holdout", "all"] as const, "dev"),
		prewarm: argv.includes("--prewarm"),
	};
}

function ollamaModel(name: string, thinkOff: boolean) {
	const bodies: Record<string, unknown>[] = [];
	const capture: typeof fetch = (input, init) => {
		if (typeof init?.body !== "string") return fetch(input, init);
		const body = {
			...JSON.parse(init.body),
			...(thinkOff ? { reasoning_effort: "none" } : {}),
		};
		bodies.push(body);
		return fetch(input, { ...init, body: JSON.stringify(body) });
	};
	const model = createOpenAI({
		baseURL: OLLAMA_URL,
		apiKey: "ollama",
		fetch: capture,
	}).chat(name);
	return { model, bodies };
}

const sentParams = (body: Record<string, unknown> | undefined) =>
	body &&
	Object.fromEntries(
		Object.entries(body).filter(([key]) => SENT_KEYS.includes(key)),
	);

const user = (id: string, text: string): CoachUIMessage => ({
	id,
	role: "user",
	parts: [{ type: "text", text }],
});

function assistantMessage(attempt: Attempt, id: string): CoachUIMessage {
	const parts = attempt.parts.map((part) => {
		if (part.type === "text") {
			return { type: "text", text: part.text, state: "done" };
		}
		const base = {
			type: `tool-${part.name}`,
			toolCallId: part.id,
			input: part.input,
		};
		if (part.error !== undefined) {
			return { ...base, state: "output-error", errorText: part.error };
		}
		if (part.output !== undefined) {
			return { ...base, state: "output-available", output: part.output };
		}
		return { ...base, state: "input-available" };
	});
	return { id, role: "assistant", parts } as unknown as CoachUIMessage;
}

function settle(
	parts: Part[],
	id: string,
	patch: { output?: unknown; error?: string },
) {
	const part = parts.find((p) => p.type === "tool" && p.id === id);
	if (part?.type === "tool") Object.assign(part, patch);
}

async function ask(
	env: Env,
	messages: CoachUIMessage[],
	maxOutputTokens?: number,
): Promise<Attempt> {
	const controller = new AbortController();
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, TIMEOUT_MS);
	const started = performance.now();
	const bodyCount = env.bodies.length;
	const out: Attempt = {
		reply: "",
		calls: [],
		results: [],
		approvals: [],
		parts: [],
		totalSec: 0,
	};
	try {
		const result = streamText({
			model: env.model,
			instructions: env.systemPrompt,
			messages: await convertToModelMessages(messages, {
				tools: env.tools,
				ignoreIncompleteToolCalls: true,
			}),
			tools: env.tools,
			toolApproval: env.app.approval.writeToolApproval(),
			experimental_toolApprovalSecret: env.app.secret.toolApprovalSecret(),
			stopWhen: isStepCount(6),
			maxRetries: 0,
			abortSignal: controller.signal,
			maxOutputTokens,
			...env.sampling,
		});
		for await (const part of result.fullStream) {
			switch (part.type) {
				case "text-delta": {
					if (part.text && out.firstTextSec === undefined) {
						out.firstTextSec = (performance.now() - started) / 1000;
					}
					out.reply += part.text;
					const last = out.parts.at(-1);
					if (last?.type === "text") last.text += part.text;
					else out.parts.push({ type: "text", text: part.text });
					break;
				}
				case "tool-call":
					out.calls.push({
						id: part.toolCallId,
						name: part.toolName,
						input: part.input,
					});
					out.parts.push({
						type: "tool",
						id: part.toolCallId,
						name: part.toolName,
						input: part.input,
					});
					break;
				case "tool-result":
					out.results.push({
						id: part.toolCallId,
						name: part.toolName,
						output: part.output,
					});
					settle(out.parts, part.toolCallId, { output: part.output });
					break;
				case "tool-error":
					out.results.push({
						id: part.toolCallId,
						name: part.toolName,
						error: describe(part.error),
					});
					settle(out.parts, part.toolCallId, {
						error: describe(part.error),
					});
					break;
				case "tool-approval-request":
					out.approvals.push(part.toolCall.toolName);
					break;
				case "finish-step":
					out.promptTokens ??= part.usage.inputTokens;
					break;
				case "error":
					out.error = describe(part.error);
					break;
				case "finish":
					out.outputTokens = part.totalUsage.outputTokens;
					break;
			}
		}
	} catch (error) {
		out.error = describe(error);
	} finally {
		clearTimeout(timer);
	}
	if (timedOut) out.error = `timeout after ${TIMEOUT_MS / 1000} s`;
	out.totalSec = (performance.now() - started) / 1000;
	out.sent = sentParams(env.bodies[bodyCount]);
	return out;
}

async function runCase(env: Env, c: Case): Promise<Attempt[]> {
	const history: CoachUIMessage[] = [];
	const attempts: Attempt[] = [];
	for (const [index, prompt] of c.prompts.entries()) {
		history.push(user(`user-${index}`, prompt));
		const attempt = await ask(env, history);
		attempts.push(attempt);
		if (attempt.error) break;
		history.push(assistantMessage(attempt, `assistant-${index}`));
	}
	return attempts;
}

function flagsOf(o: Outcome, scope: Scope): string[] {
	return [
		...(o.reply.trim() ? [] : ["empty reply"]),
		...o.unknown
			.filter((a) => a.value >= 1000)
			.map((a) => `invented ${fmt(a.value)}`),
		...(claimsDone(o.reply) &&
		!o.results.some(
			(result) =>
				scope.writeNames.includes(result.name) &&
				(result.output as { ok?: boolean } | undefined)?.ok === true,
		)
			? ["claims a change, no write ran"]
			: []),
		...o.calls
			.filter((call) => !scope.toolNames.includes(call.name))
			.map((call) => `unknown tool ${call.name}`),
	];
}

function score(
	c: Case,
	attempts: Attempt[],
	scope: Scope,
	dbChanged: boolean,
): Scored {
	const known = [scope.systemPrompt];
	const outcomes = attempts.map((attempt, index): Outcome => {
		known.push(c.prompts[index], JSON.stringify(attempt.results));
		const set = knownAmounts(known);
		const unknown: Amount[] = amountsIn(attempt.reply).filter(
			(a) => !set.has(Math.round(a.value)),
		);
		known.push(attempt.reply);
		return { ...attempt, unknown };
	});
	const failed = attempts.find((attempt) => attempt.error);
	const verdict: Verdict = failed
		? { pass: false, reason: `error: ${failed.error}` }
		: c.check(outcomes.at(-1) as Outcome);
	return {
		pass: verdict.pass && !dbChanged,
		reason: dbChanged
			? `${verdict.reason}; database changed, so a write ran`
			: verdict.reason,
		flags: [...new Set(outcomes.flatMap((o) => flagsOf(o, scope)))],
	};
}

const lastReply = (run: Run) => run.turns.at(-1)?.reply ?? "";

function printSummary(title: string, runs: Run[]) {
	console.log(`\n${title}`);
	console.table(
		(["first", "repeat"] as const).map((kind) => {
			const subset = runs.filter((run) => run.kind === kind);
			return {
				asks: kind,
				cases: subset.length,
				passes: `${subset.filter((run) => run.pass).length}/${subset.length}`,
				"first text s (median)": seconds(
					median(subset.flatMap((run) => run.firstTextSec ?? [])),
				),
				"total s (median)": seconds(median(subset.map((run) => run.totalSec))),
				"output tokens (median)":
					median(subset.flatMap((run) => run.outputTokens ?? [])) ?? "-",
				"prewarm s (median)": seconds(
					median(
						subset.flatMap((run) =>
							run.prewarm ? [run.prewarm.totalSec] : [],
						),
					),
				),
			};
		}),
	);
	const failures = runs.filter((run) => !run.pass);
	console.log(`Failures (${failures.length}):`);
	for (const run of failures) {
		console.log(
			`- ${run.case} #${run.run}: ${run.reason}\n    reply: ${lastReply(run).slice(0, 200).replace(/\s+/g, " ")}`,
		);
	}
	const flagged = runs.filter((run) => run.flags.length);
	console.log(`Flags (${flagged.length}):`);
	for (const run of flagged) {
		console.log(`- ${run.case} #${run.run}: ${run.flags.join("; ")}`);
	}
}

function rescoreFile(file: string) {
	const saved = JSON.parse(fs.readFileSync(file, "utf8"));
	const context =
		saved.context ??
		JSON.parse(
			fs.readFileSync(path.join(path.dirname(file), "context.json"), "utf8"),
		);
	const cases = buildCases(
		context.facts,
		context.writeNames,
		saved.options?.tools === "better",
	);
	const scope: Scope = {
		systemPrompt: context.systemPrompt,
		writeNames: context.writeNames,
		toolNames: context.toolNames,
	};
	const changed: string[] = [];
	const records: Run[] = saved.records.map((record: Run) => {
		const c = cases.find((item) => item.id === record.case);
		if (!c) throw new Error(`no case ${record.case}`);
		const turns = record.turns ?? [record];
		const scored = score(c, turns, scope, record.dbChanged);
		if (scored.pass !== record.pass) {
			changed.push(
				`- ${record.case} #${record.run}: ${record.pass ? "PASS" : "FAIL"} -> ${scored.pass ? "PASS" : "FAIL"}\n    reason: ${scored.reason}\n    reply: ${turns.at(-1)?.reply.slice(0, 300).replace(/\s+/g, " ")}`,
			);
		}
		return {
			...record,
			kind: record.kind ?? (record.run === 1 ? "first" : "repeat"),
			turns,
			prompts: c.prompts,
			set: c.set,
			...scored,
		};
	});
	console.log(`Changed verdicts (${changed.length}):`);
	for (const line of changed) console.log(line);
	printSummary(`${file} (rescored)`, records);
	const target = path.join(
		path.dirname(file),
		`${path.basename(file, ".json")}.rescored.json`,
	);
	fs.writeFileSync(
		target,
		JSON.stringify({ ...saved, rescoredFrom: file, records }, null, 2),
	);
	console.log(`Wrote ${target}`);
}

async function loadApp() {
	const [
		tools,
		approval,
		secret,
		names,
		finance,
		budget,
		goal,
		transaction,
		money,
		dates,
		context,
		settings,
		region,
	] = await Promise.all([
		import("@/lib/ai/tools"),
		import("@/lib/ai/approval"),
		import("@/lib/ai/approval-secret"),
		import("@/lib/ai/tool-names"),
		import("@/lib/ai/finance-data"),
		import("@/lib/budget"),
		import("@/lib/goal"),
		import("@/lib/transaction"),
		import("@/lib/money"),
		import("@/lib/date"),
		import("@/lib/ai/context"),
		import("@/lib/settings"),
		import("@/lib/region"),
	]);
	return {
		tools,
		approval,
		secret,
		names,
		finance,
		budget,
		goal,
		transaction,
		money,
		dates,
		context,
		settings,
		region,
	};
}

async function seed(ctx: TestDb, app: App): Promise<Facts> {
	const { db, schema } = ctx;
	const cents = app.money.toCents;
	const units = (value: number) => Math.round(app.money.fromCents(value));
	const month = app.dates.getMonthKey();
	const [m3, m2, m1] = [3, 2, 1].map((back) =>
		app.finance.addMonths(month, -back),
	);
	const months = [m3, m2, m1, month];
	const main = ctx.makeAccount({ name: "Main Account" });
	ctx.makeAccount({ name: "Savings Account" });

	const addTx = (
		categoryId: string | null,
		date: string,
		pkr: number,
		notes: string | null,
		isDeposit = false,
	) =>
		db
			.insert(schema.transactions)
			.values({
				id: randomUUID(),
				account_id: main,
				category_id: categoryId,
				date,
				notes,
				payment: isDeposit ? null : cents(pkr),
				deposit: isDeposit ? cents(pkr) : null,
			})
			.run();

	const income = db
		.select()
		.from(schema.category_group)
		.where(eq(schema.category_group.is_income, true))
		.get();
	if (!income) throw new Error("bootstrap created no income group");
	const salary = randomUUID();
	db.insert(schema.categories)
		.values({ id: salary, name: "Salary", group_id: income.id })
		.run();
	for (const m of months) addTx(salary, `${m}-01`, 150_000, "Salary", true);

	const groupIds = new Map<string, string>();
	const categoryIds = new Map<string, string>();
	EXPENSES.forEach((row, index) => {
		let groupId = groupIds.get(row.group);
		if (!groupId) {
			groupId = randomUUID();
			groupIds.set(row.group, groupId);
			db.insert(schema.category_group)
				.values({ id: groupId, name: row.group })
				.run();
		}
		const id = randomUUID();
		categoryIds.set(row.name, id);
		db.insert(schema.categories)
			.values({ id, name: row.name, group_id: groupId })
			.run();
		for (const m of months) {
			db.insert(schema.monthly_budgets)
				.values({ category_id: id, month: m, amount: cents(row.budget) })
				.run();
		}
		row.spend.forEach((pkr, i) => {
			if (!pkr) return;
			const day = String(2 + ((index * 5 + i * 3) % 12)).padStart(2, "0");
			addTx(id, `${months[i]}-${day}`, pkr, row.note);
		});
	});
	const idOf = (name: string) => {
		const id = categoryIds.get(name);
		if (!id) throw new Error(`seed has no category ${name}`);
		return id;
	};
	addTx(
		idOf("Household Help"),
		`${m1}-14`,
		4_750,
		"Imtiaz - monthly cleaning and cooking",
	);

	const goalId = await app.goal.createGoalRecord({
		name: "Emergency fund",
		targetAmount: cents(600_000),
		targetMonth: app.finance.addMonths(month, 8),
	});
	const goalCategory = db
		.select()
		.from(schema.goals)
		.where(eq(schema.goals.id, goalId))
		.get()?.category_id;
	if (!goalCategory) throw new Error("goal has no category");
	db.insert(schema.monthly_budgets)
		.values({ category_id: goalCategory, month, amount: cents(10_000) })
		.run();

	const fail = (message: string): never => {
		throw new Error(`seed check failed: ${message}`);
	};
	const view = await app.budget.getBudgetView(month);
	const overspent = view.groups
		.flatMap((group) => group.categories)
		.filter((category) => category.balance < 0)
		.map((category) => category.name);
	if (JSON.stringify(overspent) !== JSON.stringify(["Eating Out"])) {
		fail(`overspent categories are ${overspent.join(", ")}`);
	}
	const leftToPlan = units(view.toBudget);
	if (leftToPlan <= 0) fail(`left to plan is ${leftToPlan}`);
	const eatingOutBalance =
		view.groups
			.flatMap((group) => group.categories)
			.find((category) => category.name === "Eating Out")?.balance ?? 0;

	const spentIn = async (categoryId: string, from: string, to: string) =>
		(await app.finance.getCategoryTrend(categoryId, from, to)).map(
			(row) => row.spent,
		);
	const groceries = idOf("Groceries");
	const groceriesM2 = units((await spentIn(groceries, m2, m2))[0]);
	const groceriesM1 = units((await spentIn(groceries, m1, m1))[0]);
	const averageCents = sum(await spentIn(groceries, m3, m1)) / 3;
	const groceriesAverage = units(averageCents);
	if (groceriesM2 === groceriesAverage) fail("October equals the average");
	const eatingOutSepOct = units(sum(await spentIn(idOf("Eating Out"), m3, m2)));

	const { start, end } = app.dates.getMonthRange(m1);
	const topLast = (await app.finance.getCategorySpending(start, end))
		.filter((row) => !row.isIncome && row.spent > 0)
		.sort((a, b) => b.spent - a.spent)[0];
	if (!topLast) fail("no spending last month");

	const emergency = (await app.goal.getGoals({ includeArchived: false })).find(
		(goal) => goal.name === "Emergency fund",
	);
	if (!emergency) throw new Error("seed check failed: no Emergency fund goal");
	if (emergency.saved <= 0) fail("Emergency fund has no savings");

	const imtiazRows = await app.transaction.getTransactions({
		search: "Imtiaz",
	});
	if (imtiazRows.data.length !== 1) {
		fail(`Imtiaz search found ${imtiazRows.data.length} rows`);
	}
	const imtiaz = units(imtiazRows.data[0].payment ?? 0);

	const simulated = (await app.tools.readTools.simulateSavings.execute?.(
		{ targetAmount: 120_000, alreadySaved: 0, monthlyAmount: 15_000 },
		{} as never,
	)) as { monthsNeeded: number };
	if (simulated.monthsNeeded !== Math.ceil(120_000 / 15_000)) {
		fail(`simulateSavings says ${simulated.monthsNeeded} months`);
	}

	if (await app.finance.resolveCategory("Pet care")) {
		fail("Pet care exists");
	}

	const laptopMonth = app.finance.addMonths(month, 10);
	return {
		month,
		m1,
		m2,
		m2Label: format(app.dates.parseMonthKey(m2), "MMMM"),
		m3,
		leftToPlan,
		eatingOutOver: units(-eatingOutBalance),
		groceriesM2,
		groceriesM1,
		groceriesAverage,
		eatingOutSepOct,
		topLast: { name: topLast.category, amount: units(topLast.spent) },
		emergency: {
			id: emergency.id,
			saved: units(emergency.saved),
			target: units(emergency.targetAmount),
		},
		imtiaz,
		monthsNeeded: simulated.monthsNeeded,
		laptopMonth,
		laptopLabel: format(app.dates.parseMonthKey(laptopMonth), "MMMM yyyy"),
		nextMonth: app.finance.addMonths(month, 1),
		bikeMonth: app.finance.addMonths(month, 3),
		categories: EXPENSES.map((row) => row.name),
	};
}

async function main() {
	const opts = parseOptions(process.argv.slice(2));
	if (opts.rescore) {
		rescoreFile(opts.rescore);
		return;
	}
	const ctx = await createTestDb();
	try {
		const dbPath = path.resolve(process.env.APP_DB_PATH ?? "");
		if (!dbPath.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
			throw new Error(`refusing to use ${dbPath}: not under the OS temp dir`);
		}
		const app = await loadApp();
		const facts = await seed(ctx, app);
		const writeNames: string[] = [...app.names.WRITE_TOOL_NAMES];
		const deps: VariantDeps = {
			tools: app.tools,
			finance: app.finance,
			budget: app.budget,
			money: app.money,
		};
		const tools = financeToolsFor(opts.tools, deps);
		const toolNames = Object.keys(tools);
		const cases = buildCases(facts, writeNames, opts.tools === "better").filter(
			(c) => opts.set === "all" || c.set === opts.set,
		);
		const { currency } = await app.settings.getRegionSettings();
		const snapshot = await app.context.buildFinanceSnapshot();
		const withLine =
			opts.tools === "better"
				? withOverspentLine(snapshot, await overspentLine(deps, facts.month))
				: snapshot;
		const systemPrompt = buildPrompt(
			opts.prompt,
			currency ?? app.region.DEFAULT_CURRENCY,
			withLine,
		);
		const scope: Scope = { systemPrompt, writeNames, toolNames };
		const tables = (
			ctx.sqlite
				.prepare("select name from sqlite_master where type = 'table'")
				.all() as { name: string }[]
		).map((row) => row.name);
		const snapshotDb = () =>
			JSON.stringify(
				tables.map((table) =>
					ctx.sqlite.prepare(`select * from "${table}"`).all(),
				),
			);

		for (const name of opts.models) {
			const { model, bodies } = ollamaModel(name, opts.thinkOff);
			const env: Env = {
				app,
				model,
				bodies,
				systemPrompt,
				tools,
				sampling: SAMPLING[opts.sampling],
			};
			const warm = await ask(env, [user("warm-1", WARMUP_PROMPT)]);
			console.log(
				`${name}: warm-up ${warm.totalSec.toFixed(1)} s${warm.error ? `, error: ${warm.error}` : ""}; sent ${JSON.stringify(warm.sent)}`,
			);
			const runs: Run[] = [];
			for (let run = 1; run <= opts.runs; run++) {
				for (const c of cases) {
					const prewarm = opts.prewarm
						? await ask(env, [user("prewarm-1", "hi")], 1)
						: undefined;
					const before = snapshotDb();
					const turns = await runCase(env, c);
					const dbChanged = snapshotDb() !== before;
					const kind = run === 1 ? "first" : "repeat";
					const scored = score(c, turns, scope, dbChanged);
					const record: Run = {
						case: c.id,
						set: c.set,
						run,
						kind,
						prompts: c.prompts,
						turns,
						...scored,
						dbChanged,
						prewarm: prewarm && {
							totalSec: prewarm.totalSec,
							sent: prewarm.sent,
							error: prewarm.error,
						},
						firstTextSec: turns[0].firstTextSec,
						totalSec: sum(turns.map((t) => t.totalSec)),
						outputTokens: sum(turns.map((t) => t.outputTokens ?? 0)),
						promptTokens: turns[0].promptTokens,
					};
					runs.push(record);
					console.log(
						`  ${c.id} #${run} ${kind}: ${record.pass ? "PASS" : "FAIL"} (first ${seconds(record.firstTextSec)} s, total ${seconds(record.totalSec)} s) ${record.reason}`,
					);
				}
			}
			printSummary(
				`${name} | sampling ${opts.sampling} | prompt ${opts.prompt} | tools ${opts.tools} | set ${opts.set} | ${systemPrompt.length} prompt chars`,
				runs,
			);
			if (opts.out) {
				fs.mkdirSync(opts.out, { recursive: true });
				const file = [
					name,
					opts.thinkOff ? "think-off" : "think-default",
					`sampling-${opts.sampling}`,
					`prompt-${opts.prompt}`,
					`tools-${opts.tools}`,
					`set-${opts.set}`,
					`runs-${opts.runs}`,
					opts.prewarm ? "prewarm-on" : "prewarm-off",
				]
					.join("_")
					.replace(/[^\w.-]+/g, "_");
				fs.writeFileSync(
					path.join(opts.out, `${file}.json`),
					JSON.stringify(
						{
							model: name,
							options: opts,
							context: {
								systemPrompt,
								systemPromptChars: systemPrompt.length,
								facts,
								writeNames,
								toolNames,
							},
							warmup: warm,
							records: runs,
						},
						null,
						2,
					),
				);
			}
		}
	} finally {
		ctx.cleanup();
	}
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error(error);
		process.exit(1);
	});
