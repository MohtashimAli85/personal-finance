import { invoke } from "@tauri-apps/api/core";
import type { SmsMessage, SmsPermission } from "../../../lib/mail/sms-inbox";
import { isAndroid } from "../lib/platform";

type PluginPermission =
	| "granted"
	| "denied"
	| "prompt"
	| "prompt-with-rationale";

export type { SmsMessage, SmsPermission };

const toSmsPermission = (state: PluginPermission): SmsPermission =>
	state === "prompt-with-rationale" ? "prompt" : state;

export function smsAvailable(): boolean {
	return isAndroid();
}

export async function smsPermission(): Promise<SmsPermission> {
	if (!smsAvailable()) return "denied";
	return toSmsPermission(
		await invoke<PluginPermission>("plugin:sms|check_permissions"),
	);
}

export async function requestSmsPermission(): Promise<SmsPermission> {
	if (!smsAvailable()) return "denied";
	return toSmsPermission(
		await invoke<PluginPermission>("plugin:sms|request_permissions"),
	);
}

export async function readSmsInbox(sinceMs: number): Promise<SmsMessage[]> {
	const { messages } = await invoke<{ messages: SmsMessage[] }>(
		"plugin:sms|read_inbox",
		{ sinceMs },
	);
	return messages;
}
