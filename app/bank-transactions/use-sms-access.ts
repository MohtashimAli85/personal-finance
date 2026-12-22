import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ensureSmsAccess } from "@/lib/mail/sms-access";
import { smsPermission } from "@/lib/mail/sms-inbox";

export function useSmsAccess(enabled: boolean) {
	const [granted, setGranted] = useState<boolean | null>(null);

	useEffect(() => {
		if (!enabled) return;
		const check = async () => {
			try {
				setGranted((await smsPermission()) === "granted");
			} catch (error) {
				console.error("SMS permission check failed:", error);
				setGranted(false);
			}
		};
		check();
	}, [enabled]);

	const allow = async () => {
		try {
			const ok = await ensureSmsAccess();
			setGranted(ok);
			if (!ok) toast.error("SMS access is needed to read bank messages.");
		} catch (error) {
			console.error("SMS permission request failed:", error);
			toast.error("Couldn't request SMS access. Try again.");
		}
	};

	return { granted, allow };
}
