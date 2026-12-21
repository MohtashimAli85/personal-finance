import { isReasoningUIPart, isTextUIPart, isToolUIPart } from "ai";
import type { CoachUIMessage } from "@/lib/ai/message-types";

type Part = CoachUIMessage["parts"][number];

const FINISHED_TOOL_STATES: string[] = [
	"output-available",
	"output-error",
	"output-denied",
];

const isWaitingOnPart = (part: Part | undefined) => {
	if (!part) return true;
	if (isTextUIPart(part)) return !part.text.trim();
	if (isReasoningUIPart(part)) {
		return !part.text.trim() || part.state === "done";
	}
	if (isToolUIPart(part)) return FINISHED_TOOL_STATES.includes(part.state);
	return false;
};

export const isWaitingForReply = (
	busy: boolean,
	messages: CoachUIMessage[],
) => {
	const last = messages.at(-1);
	if (!busy || !last) return false;
	if (last.role === "user") return true;
	const parts = last.parts.filter((part) => part.type !== "step-start");
	return last.role === "assistant" && isWaitingOnPart(parts.at(-1));
};
