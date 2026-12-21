import { CoinsIcon } from "lucide-react";
import type { RegionChoice } from "@/hooks/use-region-choice";
import CurrencyCombobox from "./currency-combobox";
import OnboardingStep from "./onboarding-step";

export default function CurrencyStep({
	currency,
	setCurrency,
}: Pick<RegionChoice, "currency" | "setCurrency">) {
	return (
		<OnboardingStep
			icon={CoinsIcon}
			title="Which currency do you use?"
			description="Amounts will show in this currency. You can change it later in Settings."
		>
			<CurrencyCombobox value={currency} onChange={setCurrency} />
		</OnboardingStep>
	);
}
