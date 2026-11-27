import { notFound } from "next/navigation";
import ChatView from "@/components/chat/chat-view";
import { availableModelEntries } from "@/lib/ai/models";
import { getChat, loadChatMessages } from "@/lib/chat";
import { getProfile } from "@/lib/settings";

export default async function ChatPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	if (!(await getChat(id))) notFound();
	return (
		<ChatView
			key={id}
			id={id}
			initialMessages={await loadChatMessages(id)}
			isNew={false}
			models={await availableModelEntries()}
			hasProfile={Object.values(await getProfile()).some(Boolean)}
		/>
	);
}
