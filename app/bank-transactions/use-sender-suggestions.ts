import { useEffect, useState, useTransition } from "react";
import {
	type BankSenderConfig,
	dismissBankSenderSuggestionAction,
	listBankSenderSuggestionsAction,
	type SenderSuggestion,
} from "@/app/actions/bank/sender-config";
import { toastOnError } from "@/lib/action-result";

export function useSenderSuggestions(configs: BankSenderConfig[]) {
	const [found, setFound] = useState<SenderSuggestion[] | null>(null);
	const [, startTransition] = useTransition();

	useEffect(() => {
		let active = true;
		listBankSenderSuggestionsAction().then((result) => {
			if (active) setFound(result);
		});
		return () => {
			active = false;
		};
	}, []);

	const dismiss = (email: string) => {
		setFound((current) => current?.filter((s) => s.email !== email) ?? null);
		startTransition(async () => {
			await toastOnError(dismissBankSenderSuggestionAction(email));
		});
	};

	const configured = new Set(configs.map((config) => config.senderEmail));
	return {
		isLoading: found === null,
		suggestions: (found ?? []).filter((s) => !configured.has(s.email)),
		dismiss,
	};
}
