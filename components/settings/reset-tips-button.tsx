import { Button } from "@/components/ui/button";
import { useResetTips } from "./use-reset-tips";

export function ResetTipsButton() {
	const resetTips = useResetTips();
	return (
		<Button variant="outline" onClick={resetTips}>
			Show tips again
		</Button>
	);
}
