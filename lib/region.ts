import { z } from "zod";
import { setMoneyLocale } from "@/lib/money";

export const REGIONS = ["pk", "intl"] as const;
export type Region = (typeof REGIONS)[number];

export const DEFAULT_CURRENCY = "PKR";

const LAKH_CURRENCIES = ["PKR", "INR", "BDT", "NPR"];

export function numberLocaleFor(currency: string | null): string {
	return currency && LAKH_CURRENCIES.includes(currency) ? "en-IN" : "en-US";
}

export function applyMoneyLocale(currency: string | null) {
	setMoneyLocale(numberLocaleFor(currency));
}

export type RegionSettings = {
	region: Region | null;
	currency: string | null;
	onboardingDone: boolean;
};

export const REGION_EXAMPLES: Record<
	Region,
	{
		wallet: string;
		bank: string;
		quickAdd: string;
		quickAddByName: string;
		goal: string;
	}
> = {
	pk: {
		wallet: "JazzCash or Easypaisa",
		bank: "HBL or Meezan",
		quickAdd: "3000 fast food",
		quickAddByName: "3000 groceries",
		goal: "Eid or a new phone",
	},
	intl: {
		wallet: "PayPal or Revolut",
		bank: "your bank",
		quickAdd: "12 lunch",
		quickAddByName: "40 groceries",
		goal: "a holiday or a new phone",
	},
};

export type RegionExamples = (typeof REGION_EXAMPLES)[Region];

const SUPPORTED_CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

export const onboardingSchema = z
	.object({
		region: z.enum(REGIONS).optional(),
		currency: z.string().optional(),
	})
	.transform(
		(input, ctx): { region: Region | null; currency: string | null } => {
			if (!input.region) return { region: null, currency: null };
			if (input.region === "pk") {
				return { region: "pk", currency: DEFAULT_CURRENCY };
			}
			const currency = input.currency?.trim().toUpperCase() ?? "";
			if (!SUPPORTED_CURRENCIES.has(currency)) {
				ctx.addIssue({
					code: "custom",
					path: ["currency"],
					message: "Choose a currency.",
				});
				return z.NEVER;
			}
			return { region: "intl", currency };
		},
	);
