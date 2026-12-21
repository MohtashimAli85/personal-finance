import { Skeleton } from "@/components/ui/skeleton";
import { ChatConversationSkeleton } from "./chat-conversation-skeleton";

const CHAT_ROWS = [0, 1, 2, 3];

export function ChatLayoutSkeleton() {
	return (
		<div aria-hidden className="flex min-h-0 flex-1 gap-4">
			<aside className="hidden w-56 shrink-0 flex-col gap-2 md:flex">
				<Skeleton className="h-9 w-full" />
				{CHAT_ROWS.map((row) => (
					<Skeleton key={row} className="h-9 w-full" />
				))}
			</aside>
			<div className="flex min-h-0 min-w-0 flex-1 flex-col">
				<ChatConversationSkeleton />
			</div>
		</div>
	);
}
