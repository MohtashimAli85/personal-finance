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
	noneLabel,
}: {
	direction: Direction;
	value?: string;
	onChange: (id: string | null) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	noneLabel?: string;
}) {
	return (
		<>
			<TransactionCategoryChips
				direction={direction}
				value={value}
				onChange={onChange}
				onMore={() => onOpenChange(true)}
				noneLabel={noneLabel}
			/>
			<TransactionCategorySheet
				open={open}
				onOpenChange={onOpenChange}
				value={value}
				onChange={onChange}
				expenseOnly={!!noneLabel}
			/>
		</>
	);
}
