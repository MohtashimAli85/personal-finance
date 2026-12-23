import type { BankSource } from "@/app/bank-transactions/source-copy";

export const isAndroid = () => /Android/i.test(navigator.userAgent);

export const bankSource = (): BankSource => {
	if (!isAndroid()) return "gmail";
	return import.meta.env.VITE_SMS_IMPORT === "1" ? "sms" : "share";
};

export const aiSettingsLink = () => ({
	href: "/settings/ai",
	localServer: !isAndroid(),
});
