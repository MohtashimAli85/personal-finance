import { numberLocaleFor } from "@/lib/region";

export function budgetQuickSteps(currency: string | null) {
	const lakh = numberLocaleFor(currency) === "en-IN";
	const steps = lakh ? [1000, 5000] : [100, 500];
	const locale = numberLocaleFor(currency);
	return steps.map((step) => ({
		step,
		label: `+${step.toLocaleString(locale)}`,
	}));
}
