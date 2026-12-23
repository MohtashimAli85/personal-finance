import { Field, FieldLabel } from "@/components/ui/field";
import TransactionCategoryRow from "./transaction-category-row";

export type TransferCategory = {
	/** Money leaves the budget, rather than coming back to it. */
	leavesBudget: boolean;
	value?: string;
	onChange: (id: string | null) => void;
};

export default function TransferCategoryField({
	category,
	open,
	onOpenChange,
}: {
	category: TransferCategory;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Field>
			<FieldLabel>
				{category.leavesBudget ? "From category" : "To category"}
			</FieldLabel>
			<TransactionCategoryRow
				direction="spent"
				noneLabel="Left to plan"
				value={category.value}
				onChange={category.onChange}
				open={open}
				onOpenChange={onOpenChange}
			/>
		</Field>
	);
}
