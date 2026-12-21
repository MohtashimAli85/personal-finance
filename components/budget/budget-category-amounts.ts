export function previewAvailable(
	balance: number,
	savedBudget: number,
	draftBudget: number,
) {
	return balance + draftBudget - savedBudget;
}

export function overspentBy(available: number) {
	return Math.max(0, -available);
}
