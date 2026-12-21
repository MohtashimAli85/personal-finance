import { useState, useTransition } from "react";
import {
	addBankSenderConfigAction,
	type BankSenderConfig,
	removeBankSenderConfigAction,
	type SenderSuggestion,
	setBankSenderConfigEnabledAction,
} from "@/app/actions/bank/sender-config";
import { actionError, toastOnError } from "@/lib/action-result";

export const NEW_ACCOUNT = "__new_account__";

export function useSenderConfig() {
	const [isPending, startTransition] = useTransition();
	const [senderEmail, setSenderEmail] = useState("");
	const [accountId, setAccountId] = useState("");
	const [newAccountName, setNewAccountName] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pendingDelete, setPendingDelete] = useState<BankSenderConfig | null>(
		null,
	);

	const isNewAccount = accountId === NEW_ACCOUNT;
	const canAdd =
		senderEmail.trim() !== "" &&
		(isNewAccount ? newAccountName.trim() !== "" : accountId !== "");

	const handleAdd = () => {
		setError(null);
		startTransition(async () => {
			const result = await addBankSenderConfigAction(
				isNewAccount
					? { senderEmail, newAccountName }
					: { senderEmail, accountId },
			);
			if (result.success) {
				setSenderEmail("");
				setAccountId("");
				setNewAccountName("");
			} else {
				setError(actionError(result));
			}
		});
	};

	const pickSuggestion = (suggestion: SenderSuggestion) => {
		setError(null);
		setSenderEmail(suggestion.email);
	};

	const handleToggle = (id: string, enabled: boolean) => {
		startTransition(async () => {
			await toastOnError(setBankSenderConfigEnabledAction({ id, enabled }));
		});
	};

	const handleRemove = () => {
		if (!pendingDelete) return;
		const id = pendingDelete.id;
		setPendingDelete(null);
		startTransition(async () => {
			await toastOnError(removeBankSenderConfigAction(id));
		});
	};

	return {
		isPending,
		senderEmail,
		setSenderEmail,
		accountId,
		setAccountId,
		isNewAccount,
		newAccountName,
		setNewAccountName,
		canAdd,
		error,
		pendingDelete,
		setPendingDelete,
		handleAdd,
		pickSuggestion,
		handleToggle,
		handleRemove,
	};
}
