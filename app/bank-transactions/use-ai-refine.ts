import { useRef, useState } from "react";
import { refineBankTransactionsWithAi } from "@/app/actions/bank/ai-refine";

const MAX_REFINE_ROUNDS = 20;

export function useAiRefine() {
	const [isRefining, setIsRefining] = useState(false);
	const runningRef = useRef(false);

	const refine = async () => {
		if (runningRef.current) return;
		runningRef.current = true;
		setIsRefining(true);
		try {
			for (let round = 0; round < MAX_REFINE_ROUNDS; round++) {
				const { refined } = await refineBankTransactionsWithAi();
				if (refined === 0) break;
			}
		} catch (error) {
			console.error("AI refine failed:", error);
		} finally {
			runningRef.current = false;
			setIsRefining(false);
		}
	};

	return { isRefining, refine };
}
