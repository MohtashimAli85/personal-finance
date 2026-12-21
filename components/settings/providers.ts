import type { AiProvider, ApiKeySource } from "@/lib/settings";
import type { StatusTone } from "./status-badge";

export interface ProviderInfo {
	id: AiProvider;
	name: string;
	description: string;
	model: string;
	free: boolean;
	keyUrl: string;
}

export const PROVIDERS: ProviderInfo[] = [
	{
		id: "groq",
		name: "Groq",
		description: "Fast and free. Used first.",
		model: "GPT-OSS 120B, then GPT-OSS 20B",
		free: true,
		keyUrl: "https://console.groq.com/keys",
	},
	{
		id: "gemini",
		name: "Google Gemini",
		description: "Free. Used when Groq is busy.",
		model: "Gemini 3.5 Flash",
		free: true,
		keyUrl: "https://aistudio.google.com/apikey",
	},
	{
		id: "anthropic",
		name: "Anthropic Claude",
		description: "Paid. Used as a last resort.",
		model: "Claude Haiku",
		free: false,
		keyUrl: "https://console.anthropic.com/settings/keys",
	},
	{
		id: "openai",
		name: "OpenAI",
		description: "Paid. Used as a last resort.",
		model: "GPT-5.4 Nano",
		free: false,
		keyUrl: "https://platform.openai.com/api-keys",
	},
];

export const SOURCE_BADGE: Record<
	ApiKeySource,
	{
		label: string;
		tone: StatusTone;
	}
> = {
	env: { label: "From environment", tone: "positive" },
	stored: { label: "Connected", tone: "positive" },
	unreadable: { label: "Re-enter key", tone: "destructive" },
	none: { label: "Not set", tone: "muted" },
};
