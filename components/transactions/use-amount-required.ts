import { useRef, useState } from "react";

export const AMOUNT_REQUIRED_MESSAGE = "Enter an amount first";

export const isAmountMissing = (amount: number) => !(amount > 0);

export function useAmountRequired() {
	const [missing, setMissing] = useState(false);
	const amountInputRef = useRef<HTMLInputElement>(null);

	return {
		amountError: missing ? AMOUNT_REQUIRED_MESSAGE : undefined,
		amountInputRef,
		rejectMissingAmount: () => {
			setMissing(true);
			amountInputRef.current?.focus();
		},
		clearAmountError: () => setMissing(false),
	};
}
