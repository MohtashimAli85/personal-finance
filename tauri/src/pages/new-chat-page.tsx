import { useState } from "react";
import { useLoaderData, useLocation } from "react-router";
import ChatView from "@/components/chat/chat-view";
import { type ChatSetup, loadChatSetup } from "@/lib/views/chat";
import { aiSettingsLink, bankSource } from "../lib/platform";

export async function loader() {
	return loadChatSetup();
}

function NewChat(setup: ChatSetup) {
	const [id] = useState(() => crypto.randomUUID());
	return (
		<ChatView
			id={id}
			initialMessages={[]}
			isNew
			aiSettings={aiSettingsLink()}
			bankSource={bankSource()}
			{...setup}
		/>
	);
}

export default function NewChatPage() {
	const setup = useLoaderData() as ChatSetup;
	const { key } = useLocation();
	return <NewChat key={key} {...setup} />;
}
