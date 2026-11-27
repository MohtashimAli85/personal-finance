import { useCallback, useState } from "react";
import { addTransactionFromText } from "@/lib/quick-add/add";
import { deleteTransactionRecords } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";

export type QuickAddResult = {
	id: string;
	category: string;
	account: string;
	amount: number;
};

export function usePilotQuickAdd(onChanged: () => void) {
	const [text, setText] = useState("");
	const [result, setResult] = useState<QuickAddResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const submit = useCallback(async () => {
		setBusy(true);
		setError(null);
		try {
			const payload = await addTransactionFromText(text);
			setResult({
				id: payload.id,
				category: payload.category,
				account: payload.account,
				amount: payload.amount,
			});
			setText("");
			onChanged();
		} catch (err) {
			setResult(null);
			setError(err instanceof UserError ? err.message : String(err));
		} finally {
			setBusy(false);
		}
	}, [text, onChanged]);

	const undo = useCallback(async () => {
		if (!result) return;
		setBusy(true);
		try {
			await deleteTransactionRecords([result.id]);
			setResult(null);
			onChanged();
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setBusy(false);
		}
	}, [result, onChanged]);

	return { text, setText, result, error, busy, submit, undo };
}
