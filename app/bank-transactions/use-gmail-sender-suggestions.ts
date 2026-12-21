import { useEffect, useState, useTransition } from "react";
import {
	dismissBankSenderSuggestionAction,
	getCachedBankSenderSuggestionsAction,
	refreshBankSenderSuggestionsAction,
	type SenderSuggestion,
} from "@/app/actions/bank/sender-config";
import { toastOnError } from "@/lib/action-result";

export function useGmailSenderSuggestions(enabled: boolean) {
	const [found, setFound] = useState<SenderSuggestion[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [, startTransition] = useTransition();

	useEffect(() => {
		if (!enabled) return;
		let active = true;
		const load = async () => {
			const cached = await getCachedBankSenderSuggestionsAction();
			if (!active) return;
			if (cached) setFound(cached.suggestions);
			if (cached && !cached.stale) return;
			if (!cached) setIsLoading(true);
			const fresh = await refreshBankSenderSuggestionsAction();
			if (!active) return;
			if (fresh) setFound(fresh);
			setIsLoading(false);
		};
		load();
		return () => {
			active = false;
		};
	}, [enabled]);

	const dismiss = (email: string) => {
		setFound((current) => current.filter((s) => s.email !== email));
		startTransition(async () => {
			await toastOnError(dismissBankSenderSuggestionAction(email));
		});
	};

	return { isLoading, suggestions: found, dismiss };
}
