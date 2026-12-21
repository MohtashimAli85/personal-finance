import type { BankSenderConfig } from "@/app/actions/bank/sender-config";
import type { BankSource } from "./source-copy";
import { useGmailSenderSuggestions } from "./use-gmail-sender-suggestions";
import { useSmsSenderSuggestions } from "./use-sms-sender-suggestions";

export function useSenderSuggestions(
	configs: BankSenderConfig[],
	source: BankSource,
) {
	const gmail = useGmailSenderSuggestions(source === "gmail");
	const sms = useSmsSenderSuggestions(source === "sms");
	const active = source === "sms" ? sms : gmail;

	const configured = new Set(configs.map((config) => config.senderEmail));
	return {
		isLoading: active.isLoading,
		suggestions: active.suggestions.filter((s) => !configured.has(s.email)),
		dismiss: active.dismiss,
	};
}
