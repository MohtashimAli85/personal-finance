import {
	Field,
	FieldContent,
	FieldDescription,
	FieldLabel,
	FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { RegionChoice } from "@/hooks/use-region-choice";
import type { Region } from "@/lib/region";
import CurrencyCombobox from "./currency-combobox";

export type RegionFieldsProps = Pick<
	RegionChoice,
	"region" | "currency" | "setRegion" | "setCurrency"
>;

const OPTIONS = [
	{ value: "pk", title: "Pakistan", description: "Amounts in rupees (PKR)" },
	{
		value: "intl",
		title: "Another country",
		description: "Choose your currency",
	},
];

export default function RegionFields({
	region,
	currency,
	setRegion,
	setCurrency,
}: RegionFieldsProps) {
	return (
		<div className="flex flex-col gap-4">
			<RadioGroup
				value={region ?? ""}
				onValueChange={(value) => setRegion(value as Region)}
				aria-label="Where do you live?"
			>
				{OPTIONS.map((option) => (
					<FieldLabel key={option.value} htmlFor={`region-${option.value}`}>
						<Field orientation="horizontal">
							<FieldContent>
								<FieldTitle className="text-base">{option.title}</FieldTitle>
								<FieldDescription>{option.description}</FieldDescription>
							</FieldContent>
							<RadioGroupItem
								value={option.value}
								id={`region-${option.value}`}
							/>
						</Field>
					</FieldLabel>
				))}
			</RadioGroup>
			{region === "intl" && (
				<CurrencyCombobox value={currency} onChange={setCurrency} />
			)}
		</div>
	);
}
