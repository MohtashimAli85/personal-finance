export function defaultExpenseGroupId(groups: BudgetGroup[]) {
	const expense = groups.filter((group) => !group.is_income);
	return (
		(expense.find((group) => group.name === "Everyday") ?? expense[0])?.id ?? ""
	);
}
