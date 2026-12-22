import { formatMoney } from "@/lib/money";

/**
 * Formats a cents value for display. All money read from the database is in
 * integer cents (see lib/money.ts) - this is the shared display formatter
 * used throughout the UI.
 */
export function formatCurrency(cents: number) {
	return formatMoney(cents);
}

export const plural = (count: number, noun: string, many = `${noun}s`) =>
	`${count.toLocaleString("en-US")} ${count === 1 ? noun : many}`;

export const capCount = (count: number) => (count > 9 ? "9+" : String(count));
