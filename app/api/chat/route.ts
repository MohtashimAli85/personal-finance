import { handleChatRequest } from "@/lib/ai/chat-handler";

export function POST(request: Request) {
	return handleChatRequest(request);
}
