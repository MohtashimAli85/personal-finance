import { requestSmsPermission, smsPermission } from "@/lib/mail/sms-inbox";

export async function ensureSmsAccess(): Promise<boolean> {
	if ((await smsPermission()) === "granted") return true;
	return (await requestSmsPermission()) === "granted";
}
