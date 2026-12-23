"use client";

import TransactionCategoryChips from "./transaction-category-chips";
import TransactionCategorySheet from "./transaction-category-sheet";
import type { Direction } from "./use-transaction-direction";

export default function TransactionCategoryRow({
	direction,
	value,
	onChange,
	open,
	onOpenChange,
}: {
	direction: Direction;
	value?: string;
	onChange: (id: string | null) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<>
			<TransactionCategoryChips
				direction={direction}
				value={value}
				onChange={onChange}
				onMore={() => onOpenChange(true)}
			/>
			<TransactionCategorySheet
				open={open}
				onOpenChange={onOpenChange}
				value={value}
				onChange={onChange}
			/>
		</>
	);
}
