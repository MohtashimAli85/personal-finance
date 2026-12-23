"use client";

import { Button } from "@/components/ui/button";
import { keepFocus } from "@/lib/keep-focus";
import { cn } from "@/lib/tailwindcss/utils";
import CategoryChipMark from "./category-chip-mark";
import { useCategoryChips } from "./use-category-chips";
import type { Direction } from "./use-transaction-direction";

export default function TransactionCategoryChips({
	direction,
	value,
	onChange,
	onMore,
	flat = false,
	noneLabel,
}: {
	direction: Direction;
	value?: string;
	onChange: (id: string | null) => void;
	onMore: () => void;
	flat?: boolean;
	noneLabel?: string;
}) {
	const { chips, selectedId, moreLabel, moreSelected } = useCategoryChips(
		value,
		direction,
	);
	const idle = flat ? "ghost" : "outline";
	const size = flat ? "h-11 text-base" : "h-9 max-md:min-h-11";

	return (
		<div className={cn("flex flex-wrap gap-2", flat && "justify-center")}>
			{noneLabel && (
				<Button
					type="button"
					size="sm"
					variant={value ? idle : "default"}
					aria-pressed={!value}
					className={cn("rounded-full px-3", size)}
					onMouseDown={keepFocus}
					onClick={() => onChange(null)}
				>
					{noneLabel}
				</Button>
			)}
			{chips.map((category) => {
				const selected = category.id === selectedId;
				return (
					<Button
						key={category.id}
						type="button"
						size="sm"
						variant={selected ? "default" : idle}
						aria-pressed={selected}
						className={cn("gap-1.5 rounded-full px-3", size)}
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
				variant={moreSelected ? "default" : idle}
				className={cn("rounded-full px-3", size)}
				onClick={onMore}
			>
				{moreLabel}
			</Button>
		</div>
	);
}
