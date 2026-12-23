"use client";

import { InputNumber } from "@/components/ui/input-number";
import { fromCents } from "@/lib/money";

export default function DraftAmountInput({
	amount,
	onChange,
	className,
}: {
	amount: number | null;
	onChange: (value: string) => void;
	className?: string;
}) {
	return (
		<InputNumber
			aria-label="Amount"
			placeholder="Amount"
			className={className}
			value={amount === null ? "" : String(fromCents(amount))}
			onChange={onChange}
			onKeyDown={(event) => {
				if (event.key === "Enter") event.preventDefault();
			}}
		/>
	);
}
