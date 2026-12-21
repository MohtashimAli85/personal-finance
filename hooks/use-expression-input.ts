import { useState } from "react";
import { evaluateExpression } from "@/lib/math-expression";
import { formatMoney, fromCents, groupDigits, toCents } from "@/lib/money";

const PLAIN_NUMBER = /^\d*(\.\d*)?$/;
const ALLOWED = /^[\d.+\-*/() ]*$/;

export function displayText(raw: string, focused: boolean): string {
	if (!PLAIN_NUMBER.test(raw) || !raw) return raw;
	return focused ? groupDigits(raw) : formatMoney(toCents(raw));
}

export function caretAfter(formatted: string, nonCommaCount: number): number {
	let seen = 0;
	for (let i = 0; i < formatted.length; i++) {
		if (seen === nonCommaCount) return i;
		if (formatted[i] !== ",") seen++;
	}
	return formatted.length;
}

export function useExpressionInput({
	value,
	defaultValue,
	onChange,
}: {
	value?: string | number | readonly string[];
	defaultValue?: string | number | readonly string[];
	onChange?: (value: string) => void;
}) {
	const external = value === undefined ? undefined : String(value);
	const [text, setText] = useState(external ?? String(defaultValue ?? ""));
	const [synced, setSynced] = useState(external);
	const [invalid, setInvalid] = useState(false);
	const [focused, setFocused] = useState(false);

	if (external !== synced) {
		setSynced(external);
		if (external !== undefined && Number(external) !== Number(text)) {
			setText(external);
			setInvalid(false);
		}
	}

	const change = (input: HTMLInputElement) => {
		const typed = input.value;
		let before = typed
			.slice(0, input.selectionStart ?? typed.length)
			.replaceAll(",", "").length;
		let raw = typed.replaceAll(",", "");
		if (!ALLOWED.test(raw)) return;
		if (
			raw === text &&
			before > 0 &&
			typed.length < displayText(text, true).length
		) {
			raw = raw.slice(0, before - 1) + raw.slice(before);
			before -= 1;
		}
		setText(raw);
		setInvalid(false);
		if (PLAIN_NUMBER.test(raw)) onChange?.(raw);
		const caret = caretAfter(displayText(raw, true), before);
		requestAnimationFrame(() => input.setSelectionRange(caret, caret));
	};

	const commit = (input: HTMLInputElement) => {
		if (PLAIN_NUMBER.test(text)) return true;
		const result = evaluateExpression(text);
		if (result === null || result < 0) {
			setInvalid(true);
			return false;
		}
		const next = String(fromCents(toCents(result)));
		input.value = next;
		setText(next);
		onChange?.(next);
		return true;
	};

	const isPlain = PLAIN_NUMBER.test(text);

	return {
		text: displayText(text, focused),
		setFocused,
		invalid,
		change,
		commit,
		isExpression: !isPlain,
	};
}
