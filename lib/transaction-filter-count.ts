const FILTER_KEYS = [
	"search",
	"categoryId",
	"from",
	"to",
	"status",
	"amountMin",
	"amountMax",
] as const;

export function transactionFilterCount(
	params: Record<string, string | undefined>,
) {
	return FILTER_KEYS.filter((key) => {
		const value = params[key];
		return typeof value === "string" && value.length > 0;
	}).length;
}
