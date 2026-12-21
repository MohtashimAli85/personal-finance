"use server";

import { z } from "zod";
import { syncSmsTransactions as syncSms } from "@/lib/bank-sms-sync";
import { serverAction } from "@/lib/server-action";

const smsMessage = z.object({
	id: z.string(),
	address: z.string(),
	body: z.string(),
	date: z.number(),
});

export const syncSmsTransactions = serverAction(
	z.object({ messages: z.array(smsMessage) }),
	async ({ messages }) => ({ success: true, payload: await syncSms(messages) }),
);
