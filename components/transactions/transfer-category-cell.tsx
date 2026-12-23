import CategoryCombobox from "../categories/category-combobox";
import TransactionCategory from "./transaction-category";

export default function TransferCategoryCell({
	tx,
	onChange,
}: {
	tx: TransactionRow;
	onChange: (value: string) => void;
}) {
	const otherType = tx.counterpart_account_type;
	const editable = tx.account_type === "on_budget" && otherType;

	if (editable && (otherType === "off_budget" || tx.category_id)) {
		return (
			<CategoryCombobox
				key={tx.category_id}
				value={tx.category_id ?? undefined}
				label={tx.category_name ?? undefined}
				onChange={onChange}
				placeholder="Left to plan"
				showClear
				expenseOnly
			/>
		);
	}
	if (editable) {
		return (
			<span className="px-2.5 text-sm italic text-muted-foreground">
				Transfer
			</span>
		);
	}
	return (
		<TransactionCategory
			accountId={tx.account_id}
			value={tx.category_id ?? undefined}
			label={tx.category_name ?? undefined}
			onChange={onChange}
		/>
	);
}
