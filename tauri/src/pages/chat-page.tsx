import {
	type LoaderFunctionArgs,
	useLoaderData,
	useParams,
} from "react-router";
import ChatView from "@/components/chat/chat-view";
import { type ChatPageData, loadChatPage } from "@/lib/views/chat";
import { aiSettingsLink, bankSource } from "../lib/platform";
import NotFoundPage from "./not-found-page";

export async function loader({ params }: LoaderFunctionArgs) {
	return loadChatPage(params.id ?? "");
}

export default function ChatPage() {
	const data = useLoaderData() as ChatPageData | null;
	const id = useParams().id ?? "";
	if (!data) return <NotFoundPage />;
	const { messages, ...setup } = data;
	return (
		<ChatView
			key={id}
			id={id}
			initialMessages={messages}
			isNew={false}
			aiSettings={aiSettingsLink()}
			bankSource={bankSource()}
			{...setup}
		/>
	);
}
