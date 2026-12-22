import { Lightbulb } from "lucide-react";
import IconTile from "@/components/icon-tile";
import { SettingsRow } from "./settings-row";
import { useResetTips } from "./use-reset-tips";

export function ResetTipsRow() {
	const resetTips = useResetTips();
	return (
		<SettingsRow
			icon={<IconTile tone="neutral" icon={Lightbulb} />}
			label="Show tips again"
			onClick={resetTips}
		/>
	);
}
