"use client";

import { Button } from "@/components/ui/button";
import TransactionCategorySheet from "./transaction-category-sheet";
import { useCategoryChips } from "./use-category-chips";

export default function TransactionCategoryRow({
	value,
	onChange,
	open,
	onOpenChange,
}: {
	value?: string;
	onChange: (id: string | null) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { chips, selectedId, moreLabel } = useCategoryChips(value);
	return (
		<>
			<div className="flex flex-wrap gap-2">
				{chips.map((category) => {
					const selected = category.id === selectedId;
					return (
						<Button
							key={category.id}
							type="button"
							size="sm"
							variant={selected ? "default" : "outline"}
							aria-pressed={selected}
							className="h-9 max-md:min-h-11 rounded-full px-3"
							onClick={() => onChange(category.id)}
						>
							{category.name}
						</Button>
					);
				})}
				<Button
					type="button"
					size="sm"
					variant="outline"
					className="h-9 max-md:min-h-11 rounded-full px-3"
					onClick={() => onOpenChange(true)}
				>
					{moreLabel}
				</Button>
			</div>
			<TransactionCategorySheet
				open={open}
				onOpenChange={onOpenChange}
				value={value}
				onChange={onChange}
			/>
		</>
	);
}
