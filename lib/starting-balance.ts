export const STARTING_BALANCE_CATEGORY = "Starting Balances";

/** Groups for a picker that files new entries. Starting Balances is set by
 * accounts, so it is left out unless it is the category already on the row. */
export function withoutStartingBalances(
	groups: GroupedCategory[],
	keepId?: string | null,
): GroupedCategory[] {
	return groups
		.map((group) => ({
			...group,
			categories: group.categories.filter(
				(category) =>
					category.name !== STARTING_BALANCE_CATEGORY || category.id === keepId,
			),
		}))
		.filter((group) => group.categories.length > 0);
}
