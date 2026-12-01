import type { CoachUIMessage } from "@/lib/ai/message-types";
import { availableModelEntries, type ModelEntry } from "@/lib/ai/models";
import { getChat, loadChatMessages } from "@/lib/chat";
import { getProfile } from "@/lib/settings";

export type ChatSetup = {
	models: ModelEntry[];
	hasProfile: boolean;
};

export type ChatPageData = ChatSetup & { messages: CoachUIMessage[] };

export async function loadChatSetup(): Promise<ChatSetup> {
	return {
		models: await availableModelEntries(),
		hasProfile: Object.values(await getProfile()).some(Boolean),
	};
}

export async function loadChatPage(id: string): Promise<ChatPageData | null> {
	if (!(await getChat(id))) return null;
	return { ...(await loadChatSetup()), messages: await loadChatMessages(id) };
}
