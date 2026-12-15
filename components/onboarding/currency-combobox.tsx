import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
} from "@/components/ui/combobox";

const PRIORITY_CURRENCIES = [
	"USD",
	"EUR",
	"GBP",
	"CAD",
	"AUD",
	"AED",
	"SAR",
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
	return (
		<Combobox
			items={CURRENCY_ITEMS}
			value={selected}
			itemToStringLabel={(item) => item?.label ?? ""}
			onValueChange={(item) => {
				if (item) onChange(item.value);
			}}
		>
			<ComboboxInput
				aria-label="Currency"
				placeholder="Search currency"
				className="h-11"
			/>
			<ComboboxContent>
				<ComboboxEmpty>No currency found.</ComboboxEmpty>
				<ComboboxList>
					{(item) => (
						<ComboboxItem key={item.value} value={item}>
							{item.label}
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}
