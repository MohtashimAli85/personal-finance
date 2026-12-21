import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
} from "@/components/ui/combobox";
import { useCurrencyCombobox } from "@/hooks/use-currency-combobox";

const PRIORITY_CURRENCIES = [
	"PKR",
	"AED",
	"SAR",
	"USD",
	"GBP",
	"EUR",
	"CAD",
	"AUD",
	"QAR",
	"OMR",
	"KWD",
	"INR",
];
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const CURRENCY_ITEMS = [
	...new Set([
		...PRIORITY_CURRENCIES,
		...Intl.supportedValuesOf("currency").sort(),
	]),
].map((code) => ({
	value: code,
	label: `${code} — ${currencyNames.of(code) ?? code}`,
}));

export default function CurrencyCombobox({
	value,
	onChange,
}: {
	value?: string;
	onChange: (code: string) => void;
}) {
	const selected = CURRENCY_ITEMS.find((item) => item.value === value) ?? null;
	const search = useCurrencyCombobox(selected?.label ?? "");
	return (
		<Combobox
			items={CURRENCY_ITEMS}
			value={selected}
			itemToStringLabel={(item) => item?.label ?? ""}
			onValueChange={(item) => {
				if (item) onChange(item.value);
			}}
			{...search}
		>
			<ComboboxInput
				aria-label="Currency"
				placeholder="Search currency"
				className="h-12 text-base"
			/>
			<ComboboxContent>
				<ComboboxEmpty>No currency found.</ComboboxEmpty>
				<ComboboxList>
					{(item) => (
						<ComboboxItem
							key={item.value}
							value={item}
							className="py-2.5 text-base md:py-1 md:text-sm"
						>
							{item.label}
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}
