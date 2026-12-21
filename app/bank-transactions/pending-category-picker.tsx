import CategoryCombobox from "@/components/categories/category-combobox";
import TransactionCategorySheet from "@/components/transactions/transaction-category-sheet";
import { Button } from "@/components/ui/button";
import { usePendingCategoryPicker } from "./use-pending-category-picker";

export default function PendingCategoryPicker({
	value,
	label,
	onChange,
}: {
	value?: string;
	label?: string;
	onChange: (value: string) => void;
}) {
	const { isMobile, open, setOpen, name } = usePendingCategoryPicker(
		value,
		label,
	);

	if (!isMobile) {
		return (
			<CategoryCombobox
				value={value}
				label={label}
				onChange={onChange}
				variant="default"
			/>
		);
	}

	return (
		<>
			<Button
				variant="outline"
				className="h-9 w-full justify-start font-normal"
				onClick={() => setOpen(true)}
			>
				<span className="truncate">{name ?? "Select a category"}</span>
			</Button>
			<TransactionCategorySheet
				open={open}
				onOpenChange={setOpen}
				value={value}
				onChange={onChange}
			/>
		</>
	);
}
