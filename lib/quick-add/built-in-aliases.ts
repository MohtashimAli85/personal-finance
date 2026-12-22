const EXPENSE_ALIASES: Record<string, string[]> = {
	Transport: [
		"petrol",
		"fuel",
		"careem",
		"indrive",
		"uber",
		"bykea",
		"rickshaw",
	],
	Electricity: ["bijli", "k-electric", "kelectric", "lesco", "iesco"],
	Gas: ["sui gas", "ssgc", "sngpl"],
	Groceries: [
		"doodh",
		"milk",
		"sabzi",
		"atta",
		"anday",
		"grocery",
		"kiryana",
		"imtiaz",
		"chase up",
		"al-fatah",
	],
	"Fast food": [
		"kfc",
		"mcdonalds",
		"foodpanda",
		"pizza",
		"burger",
		"shawarma",
		"biryani",
		"karahi",
		"samosa",
		"paratha",
		"nashta",
		"chai",
		"tea",
		"coffee",
	],
	"Internet & mobile": [
		"jazzcash",
		"easyload",
		"load",
		"zong",
		"jazz",
		"telenor",
		"ufone",
		"ptcl",
		"internet",
		"wifi",
		"balance",
		"package",
	],
	Rent: ["rent", "kiraya"],
	Charity: ["zakat", "sadqa", "sadaqah", "khairat", "charity"],
};

// "pay" is left out on purpose: it would claim "pay gas bill" and similar
// expense lines as salary.
export const BUILT_IN_INCOME_ALIASES: Record<string, string[]> = {
	Salary: ["salary", "tankhwa", "tankhuwa", "paycheck", "wages"],
	"Other income": ["bonus", "freelance", "profit", "refund", "commission"],
};

export const BUILT_IN_ALIASES: Record<string, string[]> = {
	...EXPENSE_ALIASES,
	...BUILT_IN_INCOME_ALIASES,
};
