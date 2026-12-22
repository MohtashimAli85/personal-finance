import { useEffect, useState } from "react";
import type { SenderSuggestion } from "@/lib/mail/sender-suggestions";
import { readSmsInbox, smsPermission } from "@/lib/mail/sms-inbox";
import { rankSmsSenderSuggestions } from "@/lib/mail/sms-sender-suggestions";

const LOOKBACK_MS = 90 * 24 * 60 * 60 * 1000;

export function useSmsSenderSuggestions(enabled: boolean) {
	const [found, setFound] = useState<SenderSuggestion[]>([]);
	const [isLoading, setIsLoading] = useState(false);

	useEffect(() => {
		if (!enabled) return;
		let active = true;
		const load = async () => {
			setIsLoading(true);
			try {
				if ((await smsPermission()) !== "granted") return;
				const messages = await readSmsInbox(Date.now() - LOOKBACK_MS);
				if (active) setFound(rankSmsSenderSuggestions(messages));
			} catch (error) {
				console.error("SMS sender suggestions failed:", error);
			} finally {
				if (active) setIsLoading(false);
			}
		};
		load();
		return () => {
			active = false;
		};
	}, [enabled]);

	const dismiss = (sender: string) => {
		setFound((current) => current.filter((s) => s.email !== sender));
	};

	return { isLoading, suggestions: found, dismiss };
}
