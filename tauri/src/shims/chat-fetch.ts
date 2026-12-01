import { handleChatRequest } from "@/lib/ai/chat-handler";

export const chatFetch: typeof fetch = (input, init) =>
	handleChatRequest(new Request(input, init));
