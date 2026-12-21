import type { BankSource } from "@/app/bank-transactions/source-copy";

export const isAndroid = () => /Android/i.test(navigator.userAgent);

export const bankSource = (): BankSource => (isAndroid() ? "sms" : "gmail");

export const aiSettingsLink = () => ({
	href: "/settings/ai",
	localServer: !isAndroid(),
});
