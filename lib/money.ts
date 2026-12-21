/**
 * Money is stored and computed as integer minor units (cents/paisa) so that
 * running-total arithmetic (account balances, budget carryover) cannot drift
 * the way repeated floating-point addition does. Convert to/from a decimal
 * "display" value only at the edges: form inputs, CSV/email parsing, and
 * rendering.
 */

export function toCents(value: unknown): number {
	const num = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(num)) return 0;
	return Math.round(num * 100);
}

export function fromCents(cents: unknown): number {
	const num = typeof cents === "number" ? cents : Number(cents);
	if (!Number.isFinite(num)) return 0;
	return num / 100;
}

let moneyLocale = "en-US";

export function setMoneyLocale(locale: string) {
	moneyLocale = locale;
}

export function formatMoney(
	cents: unknown,
	options?: { currency?: string; locale?: string },
): string {
	const value = fromCents(cents);
	if (value === 0) return "0";
	const locale = options?.locale ?? moneyLocale;
	try {
		if (options?.currency) {
			return new Intl.NumberFormat(locale, {
				style: "currency",
				currency: options.currency,
				maximumFractionDigits: 0,
			}).format(value);
		}
		return new Intl.NumberFormat(locale, {
			maximumFractionDigits: 2,
			minimumFractionDigits: 0,
		}).format(value);
	} catch {
		return value.toFixed(2);
	}
}

export function groupDigits(text: string): string {
	const dot = text.indexOf(".");
	const whole = dot === -1 ? text : text.slice(0, dot);
	const fraction = dot === -1 ? "" : text.slice(dot);
	if (!whole) return fraction;
	const grouped = new Intl.NumberFormat(moneyLocale, {
		useGrouping: true,
		maximumFractionDigits: 0,
	}).format(BigInt(whole));
	return grouped + fraction;
}

/** Sums an array of possibly-null cent amounts, ignoring nulls/undefined. */
export function sumCents(values: (number | null | undefined)[]): number {
	return values.reduce<number>((sum, v) => sum + (v ?? 0), 0);
}

export function formatCompactMoney(value: number): string {
	return new Intl.NumberFormat(moneyLocale, {
		notation: "compact",
		maximumFractionDigits: 1,
	}).format(value);
}
