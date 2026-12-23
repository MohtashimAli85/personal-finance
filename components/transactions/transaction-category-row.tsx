"use client";

import { Button } from "@/components/ui/button";
import { keepFocus } from "@/lib/keep-focus";
import CategoryChipMark from "./category-chip-mark";
import TransactionCategorySheet from "./transaction-category-sheet";
import { useCategoryChips } from "./use-category-chips";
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
	const { chips, selectedId, moreLabel, moreSelected } = useCategoryChips(
		value,
		direction,
	);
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
							className="h-9 max-md:min-h-11 gap-1.5 rounded-full px-3"
							onMouseDown={keepFocus}
							onClick={() => onChange(category.id)}
						>
							<CategoryChipMark
								name={category.name}
								tone={category.tone}
								selected={selected}
							/>
							{category.name}
						</Button>
					);
				})}
				<Button
					type="button"
					size="sm"
					variant={moreSelected ? "default" : "outline"}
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
