import CurrencyCombobox from "@/components/onboarding/currency-combobox";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useRegionSetting } from "./use-region-setting";

export default function RegionSetting() {
	const { currency, isPending, changeCurrency } = useRegionSetting();
	return (
		<Card>
			<CardContent className="flex items-center gap-3">
				<div className="min-w-0 flex-1">
					<CurrencyCombobox value={currency} onChange={changeCurrency} />
				</div>
				{isPending && <Spinner />}
			</CardContent>
		</Card>
	);
}
