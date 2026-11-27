import { asc, desc, eq, sql } from "drizzle-orm";
import type { CoachUIMessage } from "@/lib/ai/message-types";
import { db, type Executor, withTransaction } from "@/lib/db";
import { chat_messages, chats } from "@/lib/db/schema";

export interface ChatSummary {
	id: string;
	title: string | null;
	updatedAt: string | null;
}

export const CHAT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export async function listChats(
	executor: Executor = db,
): Promise<ChatSummary[]> {
	return await executor
		.select({ id: chats.id, title: chats.title, updatedAt: chats.updated_at })
		.from(chats)
		.orderBy(desc(chats.updated_at), desc(chats.created_at))
		.all();
}

export async function getChat(
	id: string,
	executor: Executor = db,
): Promise<ChatSummary | null> {
	if (!CHAT_ID_RE.test(id)) return null;
	return (
		(await executor
			.select({ id: chats.id, title: chats.title, updatedAt: chats.updated_at })
			.from(chats)
			.where(eq(chats.id, id))
			.get()) ?? null
	);
}

export async function ensureChat(id: string, executor: Executor = db) {
	if (!CHAT_ID_RE.test(id)) throw new Error("Invalid chat id");
	await executor
		.insert(chats)
		.values({ id })
		.onConflictDoNothing()
		.run();
}

export async function loadChatMessages(
	chatId: string,
	executor: Executor = db,
): Promise<CoachUIMessage[]> {
	return (
		await executor
			.select()
			.from(chat_messages)
			.where(eq(chat_messages.chat_id, chatId))
			.orderBy(asc(chat_messages.position))
			.all()
	).map((row) => ({
		id: row.id,
		role: row.role as CoachUIMessage["role"],
		parts: JSON.parse(row.parts),
		...(row.metadata ? { metadata: JSON.parse(row.metadata) } : {}),
	}));
}

export async function saveChatMessages(
	chatId: string,
	messages: CoachUIMessage[],
	options: { onlyIfCurrent?: boolean } = {},
): Promise<boolean> {
	return await withTransaction(async (tx) => {
		if (!(await getChat(chatId, tx))) return false;
		if (options.onlyIfCurrent) {
			const incoming = new Set(messages.map((message) => message.id));
			const stored = await tx
				.select({ id: chat_messages.id })
				.from(chat_messages)
				.where(eq(chat_messages.chat_id, chatId))
				.all();
			if (stored.some((row) => !incoming.has(row.id))) return false;
		}
		await tx
			.delete(chat_messages)
			.where(eq(chat_messages.chat_id, chatId))
			.run();
		for (const [position, message] of messages.entries()) {
			await tx
				.insert(chat_messages)
				.values({
					id: message.id,
					chat_id: chatId,
					position,
					role: message.role,
					parts: JSON.stringify(message.parts),
					metadata: message.metadata ? JSON.stringify(message.metadata) : null,
				})
				.run();
		}
		await tx
			.update(chats)
			.set({ updated_at: sql`(datetime('now'))` })
			.where(eq(chats.id, chatId))
			.run();
		return true;
	});
}

export async function setChatTitle(chatId: string, title: string) {
	await db
		.update(chats)
		.set({ title: title.trim().slice(0, 80) || null })
		.where(eq(chats.id, chatId))
		.run();
}

export async function deleteChatRecord(chatId: string) {
	await db.delete(chats).where(eq(chats.id, chatId)).run();
}
