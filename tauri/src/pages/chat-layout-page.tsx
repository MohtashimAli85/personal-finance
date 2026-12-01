import { Outlet, useLoaderData } from "react-router";
import ChatShell from "@/components/chat/chat-shell";
import { type ChatSummary, listChats } from "@/lib/chat";

export async function loader() {
	return listChats();
}

export default function ChatLayoutPage() {
	const chats = useLoaderData() as ChatSummary[];
	return (
		<ChatShell initialChats={chats}>
			<Outlet />
		</ChatShell>
	);
}
