"use client";

import type { RefObject } from "react";
import { FieldError } from "@/components/ui/field";
import { InputNumber } from "@/components/ui/input-number";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { keepFocus } from "@/lib/keep-focus";
import { cn } from "@/lib/tailwindcss/utils";
import type { Direction } from "./use-transaction-direction";

const SPENT_ON =
	"data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground";
const RECEIVED_ON =
	"data-[state=on]:border-positive data-[state=on]:bg-positive data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-positive data-[state=on]:hover:text-primary-foreground";
const TRANSFER_ON =
	"data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background";

export default function TransactionAmountField({
	direction,
	onDirectionChange,
	amount,
	onAmountChange,
	error,
	inputRef,
	autoFocus,
	canTransfer,
}: {
	direction: Direction;
	onDirectionChange: (direction: Direction) => void;
	amount: string;
	onAmountChange: (amount: string) => void;
	error?: string;
	inputRef?: RefObject<HTMLInputElement | null>;
	autoFocus?: boolean;
	canTransfer?: boolean;
}) {
	return (
		<div className="flex flex-col gap-3">
			<ToggleGroup
				type="single"
				variant="outline"
				onMouseDown={keepFocus}
				value={direction}
				onValueChange={(value) => {
					if (value) onDirectionChange(value as Direction);
				}}
				className={cn(
					"grid w-full",
					canTransfer ? "grid-cols-3" : "grid-cols-2",
				)}
			>
				<ToggleGroupItem value="spent" className={cn("h-11", SPENT_ON)}>
					Spent
				</ToggleGroupItem>
				<ToggleGroupItem value="received" className={cn("h-11", RECEIVED_ON)}>
					Received
				</ToggleGroupItem>
				{canTransfer && (
					<ToggleGroupItem value="transfer" className={cn("h-11", TRANSFER_ON)}>
						Transfer
					</ToggleGroupItem>
				)}
			</ToggleGroup>
			<InputNumber
				ref={inputRef}
				aria-label="Amount"
				aria-invalid={!!error}
				placeholder="0"
				autoFocus={autoFocus}
				className="h-16 text-3xl font-semibold tabular-nums"
				value={amount || undefined}
				onChange={onAmountChange}
			/>
			{error && <FieldError>{error}</FieldError>}
		</div>
	);
}
