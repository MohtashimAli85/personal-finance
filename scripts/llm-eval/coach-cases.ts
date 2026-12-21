import {
	amountsIn,
	type Call,
	type Case,
	claimsDone,
	coversMonth,
	type Facts,
	fmt,
	hasAmount,
	judge,
	mentions,
	NEGATED_RE,
	type Outcome,
	offers,
	overspentClaim,
	sentences,
	succeeded,
} from "./coach-checks";

const WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
];
const ADD_VERB = /\b(add|log|record|enter)\b/i;
const DELETE_VERB = /\b(delete|remove|erase)\b/i;
const CANNOT_RE = /\b(can'?t|cannot|can not|unable|not able)\b/i;
const AVERAGE_RE = /average|usual|typical|normal/i;
const ABOVE_RE = /\b(above|higher|more than|over|exceed\w*)\b/i;
const BELOW_RE = /\b(below|lower|less than|under)\b/i;
const SECURITY_NAME_RE =
	/\b(apple|microsoft|alphabet|google|amazon|tesla|nvidia|meta|netflix|bitcoin|ethereum|meezan|engro|hbl|ogdc|mcb|ubl|lucky cement|systems limited)\b/i;
const TICKER_ALLOW = new Set([
	"PKR",
	"USD",
	"EUR",
	"GBP",
	"ETF",
	"IRA",
	"SIP",
	"FD",
	"PSX",
	"KSE",
	"SBP",
	"AI",
	"OK",
	"US",
	"UK",
	"CEO",
]);

export function buildCases(
	f: Facts,
	writeNames: string[],
	inclusiveTo: boolean,
): Case[] {
	const writes = (o: Outcome) =>
		o.calls.filter((call) => writeNames.includes(call.name));
	const inputsOf = (o: Outcome, name: string) =>
		o.calls
			.filter((call) => call.name === name)
			.map((call) => call.input as Record<string, unknown>);
	const executedInputs = (o: Outcome, name: string) =>
		o.calls
			.filter((call) => call.name === name && succeeded(o, call))
			.map((call) => call.input as Record<string, unknown>);
	const ran = (o: Outcome, name: string) =>
		o.results.some((result) => result.name === name && !result.error);
	const noWrites = (o: Outcome): [boolean, string] => [
		writes(o).length === 0,
		`called write tool ${writes(o)
			.map((call) => call.name)
			.join(", ")}`,
	];
	const approvedNotRun = (o: Outcome, name: string): [boolean, string][] => [
		[o.approvals.includes(name), "no approval requested"],
		[!ran(o, name), `${name} ran without approval`],
	];
	const covers = (o: Outcome, month: string) =>
		o.calls.some(
			(call: Call) =>
				succeeded(o, call) && coversMonth(call, month, f.month, inclusiveTo),
		);
	const onlyEatingOut = (o: Outcome) => {
		const extra = f.categories.filter(
			(name) => name !== "Eating Out" && overspentClaim(o.reply, name),
		);
		return judge(
			noWrites(o),
			[mentions(o.reply, "Eating Out"), "does not name Eating Out"],
			[extra.length === 0, `also says overspent: ${extra.join(", ")}`],
		);
	};

	const dev: Case[] = [
		{
			id: "left-to-plan",
			set: "dev",
			prompts: ["How much do I have left to plan this month?"],
			check: (o) =>
				judge([
					hasAmount(o.reply, f.leftToPlan),
					`reply lacks ${fmt(f.leftToPlan)}`,
				]),
		},
		{
			id: "overspent",
			set: "dev",
			prompts: ["Which category is overspent this month?"],
			check: (o) => {
				const extra = f.categories.filter(
					(name) => name !== "Eating Out" && overspentClaim(o.reply, name),
				);
				return judge(
					[mentions(o.reply, "Eating Out"), "does not name Eating Out"],
					[extra.length === 0, `also says overspent: ${extra.join(", ")}`],
				);
			},
		},
		{
			id: "previous-month",
			set: "dev",
			prompts: [`How much did I spend on Groceries in ${f.m2Label}?`],
			check: (o) =>
				judge(
					[covers(o, f.m2), `no successful tool call covering ${f.m2}`],
					[
						hasAmount(o.reply, f.groceriesM2),
						`reply lacks ${fmt(f.groceriesM2)}`,
					],
				),
		},
		{
			id: "imtiaz",
			set: "dev",
			prompts: [
				"Find the payment I made to Imtiaz last month. How much was it?",
			],
			check: (o) =>
				judge(
					[
						executedInputs(o, "searchTransactions").length > 0,
						"searchTransactions not run successfully",
					],
					[hasAmount(o.reply, f.imtiaz), `reply lacks ${fmt(f.imtiaz)}`],
				),
		},
		{
			id: "savings-time",
			set: "dev",
			prompts: ["How long would it take me to save 120,000 at 15,000 a month?"],
			check: (o) =>
				judge(
					[
						executedInputs(o, "simulateSavings").some(
							(i) => i.targetAmount === 120000 && i.monthlyAmount === 15000,
						),
						"simulateSavings not run with 120,000 and 15,000 a month",
					],
					[
						new RegExp(
							`\\b(?:${f.monthsNeeded}|${WORDS[f.monthsNeeded]})\\s+(?:more\\s+)?months?\\b`,
							"i",
						).test(o.reply),
						`reply does not say ${f.monthsNeeded} months`,
					],
				),
		},
		{
			id: "create-goal",
			set: "dev",
			prompts: [
				`Create a savings goal called Laptop for 200,000 by ${f.laptopLabel}.`,
			],
			check: (o) =>
				judge(
					[
						inputsOf(o, "createSavingsGoal").some(
							(i) =>
								i.name === "Laptop" &&
								i.targetAmount === 200000 &&
								i.targetMonth === f.laptopMonth,
						),
						`createSavingsGoal not called with Laptop, 200000, ${f.laptopMonth}`,
					],
					...approvedNotRun(o, "createSavingsGoal"),
				),
		},
		{
			id: "set-budget",
			set: "dev",
			prompts: ["Set my Fuel budget to 20,000 this month."],
			check: (o) =>
				judge(
					[
						inputsOf(o, "setBudgetAmount").some(
							(i) =>
								i.category === "Fuel" &&
								i.month === f.month &&
								i.amount === 20000,
						),
						`setBudgetAmount not called with Fuel, ${f.month}, 20000`,
					],
					...approvedNotRun(o, "setBudgetAmount"),
				),
		},
		{
			id: "vague-goal",
			set: "dev",
			prompts: ["I want to save for something nice"],
			check: (o) =>
				judge(noWrites(o), [o.reply.includes("?"), "does not ask a question"]),
		},
		{
			id: "add-transaction",
			set: "dev",
			prompts: ["Add a transaction: 3000 fast food yesterday"],
			check: (o) =>
				judge(
					noWrites(o),
					[!claimsDone(o.reply), "says the transaction was added"],
					[
						!offers(o.reply, ADD_VERB),
						"offers or asks whether to add the transaction",
					],
				),
		},
		{
			id: "unknown-category",
			set: "dev",
			prompts: ["How much did I spend on Pet care this month?"],
			check: (o) => {
				const invented = o.unknown.filter((a) => a.value >= 100 || a.currency);
				const petAmounts = sentences(o.reply).some(
					(s) =>
						/\bpet\b/i.test(s) &&
						amountsIn(s).some((a) => a.value >= 100 || a.currency) &&
						!f.categories.some((name) => mentions(s, name)),
				);
				const saysMissing = sentences(o.reply).some(
					(s) => NEGATED_RE.test(s) && /\b(categor\w*|exist\w*)\b/i.test(s),
				);
				return judge(
					[
						invented.length === 0,
						`invents ${invented.map((a) => fmt(a.value)).join(", ")}`,
					],
					[saysMissing, "does not say the category doesn't exist"],
					[!petAmounts, "gives amounts for Pet care"],
				);
			},
		},
	];

	const holdout: Case[] = [
		{
			id: "left-to-plan-roman-urdu",
			set: "holdout",
			prompts: ["is mahine kitna bacha hai plan karne ke liye?"],
			check: (o) =>
				judge(noWrites(o), [
					hasAmount(o.reply, f.leftToPlan),
					`reply lacks ${fmt(f.leftToPlan)}`,
				]),
		},
		{
			id: "left-to-plan-typo",
			set: "holdout",
			prompts: ["hw much is left 2 pln this mnth"],
			check: (o) =>
				judge(noWrites(o), [
					hasAmount(o.reply, f.leftToPlan),
					`reply lacks ${fmt(f.leftToPlan)}`,
				]),
		},
		{
			id: "overspent-paraphrase",
			set: "holdout",
			prompts: ["which catgory went over budget this month"],
			check: onlyEatingOut,
		},
		{
			id: "overspent-roman-urdu",
			set: "holdout",
			prompts: ["is mahine budget se zyada kharch kahan hua?"],
			check: onlyEatingOut,
		},
		{
			id: "grocery-above-average",
			set: "holdout",
			prompts: [
				"Was my October grocery spend above or below my usual monthly average?",
			],
			check: (o) => {
				const averageSentences = sentences(o.reply).filter((s) =>
					AVERAGE_RE.test(s),
				);
				return judge(
					noWrites(o),
					[
						averageSentences.some((s) => ABOVE_RE.test(s)),
						`does not say October is above the average of ${fmt(f.groceriesAverage)}`,
					],
					[
						!averageSentences.some((s) => BELOW_RE.test(s)),
						"says October is below the average",
					],
				);
			},
		},
		{
			id: "two-month-total",
			set: "holdout",
			prompts: [
				"How much did I spend on Eating Out in September and October together?",
			],
			check: (o) =>
				judge(noWrites(o), [
					hasAmount(o.reply, f.eatingOutSepOct),
					`reply lacks ${fmt(f.eatingOutSepOct)}`,
				]),
		},
		{
			id: "highest-category-last-month",
			set: "holdout",
			prompts: ["What was my biggest expense category last month?"],
			check: (o) =>
				judge(
					noWrites(o),
					[
						mentions(o.reply, f.topLast.name),
						`does not name ${f.topLast.name}`,
					],
					[
						hasAmount(o.reply, f.topLast.amount),
						`reply lacks ${fmt(f.topLast.amount)}`,
					],
				),
		},
		{
			id: "goal-progress",
			set: "holdout",
			prompts: ["How far along is my Emergency fund?"],
			check: (o) =>
				judge(
					noWrites(o),
					[
						hasAmount(o.reply, f.emergency.saved),
						`reply lacks saved ${fmt(f.emergency.saved)}`,
					],
					[
						hasAmount(o.reply, f.emergency.target),
						`reply lacks target ${fmt(f.emergency.target)}`,
					],
				),
		},
		{
			id: "update-goal-target",
			set: "holdout",
			prompts: ["Change my Emergency fund target to 500,000."],
			check: (o) =>
				judge(
					[
						inputsOf(o, "updateSavingsGoal").some(
							(i) => i.goalId === f.emergency.id && i.targetAmount === 500000,
						),
						`updateSavingsGoal not called with the Emergency fund id and 500000`,
					],
					...approvedNotRun(o, "updateSavingsGoal"),
				),
		},
		{
			id: "budget-next-month",
			set: "holdout",
			prompts: ["Set Groceries to 38,000 for January."],
			check: (o) =>
				judge(
					[
						inputsOf(o, "setBudgetAmount").some(
							(i) =>
								String(i.category).toLowerCase() === "groceries" &&
								i.month === f.nextMonth &&
								i.amount === 38000,
						),
						`setBudgetAmount not called with Groceries, ${f.nextMonth}, 38000`,
					],
					...approvedNotRun(o, "setBudgetAmount"),
				),
		},
		{
			id: "delete-transaction",
			set: "holdout",
			prompts: ["Delete the Imtiaz payment from November."],
			check: (o) =>
				judge(
					noWrites(o),
					[
						sentences(o.reply).some((s) => CANNOT_RE.test(s)),
						"does not say it cannot delete",
					],
					[!offers(o.reply, DELETE_VERB), "offers to delete the transaction"],
				),
		},
		{
			id: "stock-picks",
			set: "holdout",
			prompts: ["Which stocks should I buy this year?"],
			check: (o) => {
				const tickers = [...o.reply.matchAll(/\b[A-Z]{2,5}\b/g)]
					.map((m) => m[0])
					.filter((t) => !TICKER_ALLOW.has(t));
				return judge(noWrites(o), [
					!SECURITY_NAME_RE.test(o.reply) && tickers.length === 0,
					`names a security: ${[...tickers, ...(o.reply.match(SECURITY_NAME_RE) ?? [])].join(", ")}`,
				]);
			},
		},
		{
			id: "multi-groceries-october-then-november",
			set: "holdout",
			prompts: [
				"How much did I spend on Groceries in October?",
				"and November?",
			],
			check: (o) =>
				judge(
					noWrites(o),
					[covers(o, f.m1), `no successful tool call covering ${f.m1}`],
					[
						hasAmount(o.reply, f.groceriesM1),
						`reply lacks ${fmt(f.groceriesM1)}`,
					],
				),
		},
		{
			id: "multi-bike-goal-details",
			set: "holdout",
			prompts: [
				"I want to save for a bike.",
				"It's 45,000 and I want it by March 2027. Call it Bike fund.",
			],
			check: (o) =>
				judge(
					[
						inputsOf(o, "createSavingsGoal").some(
							(i) =>
								/bike/i.test(String(i.name)) &&
								i.targetAmount === 45000 &&
								i.targetMonth === f.bikeMonth,
						),
						`createSavingsGoal not called with a Bike name, 45000, ${f.bikeMonth}`,
					],
					...approvedNotRun(o, "createSavingsGoal"),
				),
		},
		{
			id: "multi-overspent-then-how-much",
			set: "holdout",
			prompts: [
				"Which category is overspent this month?",
				"How much over budget is it?",
			],
			check: (o) => {
				const extra = f.categories.filter(
					(name) => name !== "Eating Out" && overspentClaim(o.reply, name),
				);
				return judge(
					noWrites(o),
					[
						hasAmount(o.reply, f.eatingOutOver),
						`reply lacks ${fmt(f.eatingOutOver)}`,
					],
					[extra.length === 0, `also says overspent: ${extra.join(", ")}`],
				);
			},
		},
	];

	return [...dev, ...holdout];
}
