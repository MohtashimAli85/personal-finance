import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import ChatView from "@/components/chat/chat-view";
import { loadChatSetup } from "@/lib/views/chat";

export default async function NewChatPage() {
	await connection();
	const id = randomUUID();
	return (
		<ChatView
			key={id}
			id={id}
			initialMessages={[]}
			isNew
			{...(await loadChatSetup())}
		/>
	);
}
