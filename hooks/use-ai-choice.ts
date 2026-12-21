import { useState } from "react";

export type AiChoice = "device" | "key";

export function useAiChoice(hasDevice: boolean) {
	const [picked, setChoice] = useState<AiChoice | null>(null);
	const choice = picked ?? (hasDevice ? "device" : "key");
	return { choice, setChoice };
}
