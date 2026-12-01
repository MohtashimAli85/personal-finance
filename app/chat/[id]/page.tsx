import { notFound } from "next/navigation";
import ChatView from "@/components/chat/chat-view";
import { loadChatPage } from "@/lib/views/chat";

export default async function ChatPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const data = await loadChatPage(id);
	if (!data) notFound();
	const { messages, ...setup } = data;
	return (
		<ChatView
			key={id}
			id={id}
			initialMessages={messages}
			isNew={false}
			{...setup}
		/>
	);
}
