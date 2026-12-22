import { Coins } from "lucide-react";
import IconTile from "@/components/icon-tile";
import CurrencyCombobox from "@/components/onboarding/currency-combobox";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { SettingsRow } from "./settings-row";
import { useCurrencyRow } from "./use-currency-row";

export default function CurrencyRow() {
	const { currency, open, setOpen, choose } = useCurrencyRow();
	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={setOpen}
			title="Currency"
			description="Amounts will show in this currency."
			trigger={
				<SettingsRow
					icon={<IconTile tone="neutral" icon={Coins} />}
					label="Currency"
					value={currency}
				/>
			}
		>
			<CurrencyCombobox value={currency} onChange={choose} />
		</ResponsiveSheet>
	);
}
