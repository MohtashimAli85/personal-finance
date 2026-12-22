import TransactionCheckbox from "@/components/transactions/transaction-checkbox";

export default function PendingRowSelect({ id }: { id: string }) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the checkbox button inside is the labelled control; the label only widens its tap area
		<label className="flex size-11 shrink-0 items-center justify-center md:size-auto">
			<TransactionCheckbox id={id} alwaysVisible />
		</label>
	);
}
