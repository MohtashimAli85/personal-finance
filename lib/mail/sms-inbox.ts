export type SmsMessage = {
	id: string;
	address: string;
	body: string;
	date: number;
};
export type SmsPermission = "granted" | "denied" | "prompt";

export function smsAvailable(): boolean {
	return false;
}

export async function smsPermission(): Promise<SmsPermission> {
	return "denied";
}

export async function requestSmsPermission(): Promise<SmsPermission> {
	return "denied";
}

export async function readSmsInbox(_sinceMs: number): Promise<SmsMessage[]> {
	throw new Error("SMS isn't available on this device");
}
