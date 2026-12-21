"use client";

import { InputNumber } from "@/components/ui/input-number";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/tailwindcss/utils";
import type { Direction } from "./use-transaction-direction";

const SPENT_ON =
	"data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground";
const RECEIVED_ON =
	"data-[state=on]:border-positive data-[state=on]:bg-positive data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-positive data-[state=on]:hover:text-primary-foreground";
const TRANSFER_ON =
	"data-[state=on]:border-secondary-foreground data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground data-[state=on]:hover:bg-secondary data-[state=on]:hover:text-secondary-foreground";

export default function TransactionAmountField({
	direction,
	onDirectionChange,
	amount,
	onAmountChange,
	autoFocus,
	canTransfer,
}: {
	direction: Direction;
	onDirectionChange: (direction: Direction) => void;
	amount: string;
	onAmountChange: (amount: string) => void;
	autoFocus?: boolean;
	canTransfer?: boolean;
}) {
	return (
		<div className="flex flex-col gap-3">
			<ToggleGroup
				type="single"
				variant="outline"
				value={direction}
				onValueChange={(value) => {
					if (value) onDirectionChange(value as Direction);
				}}
				className={cn(
					"grid w-full",
					canTransfer ? "grid-cols-3" : "grid-cols-2",
				)}
			>
				<ToggleGroupItem value="spent" className={cn("h-10", SPENT_ON)}>
					Spent
				</ToggleGroupItem>
				<ToggleGroupItem value="received" className={cn("h-10", RECEIVED_ON)}>
					Received
				</ToggleGroupItem>
				{canTransfer && (
					<ToggleGroupItem value="transfer" className={cn("h-10", TRANSFER_ON)}>
						Transfer
					</ToggleGroupItem>
				)}
			</ToggleGroup>
			<InputNumber
				aria-label="Amount"
				placeholder="0"
				autoFocus={autoFocus}
				className="h-16 text-3xl font-semibold tabular-nums"
				value={amount || undefined}
				onChange={onAmountChange}
			/>
		</div>
	);
}
