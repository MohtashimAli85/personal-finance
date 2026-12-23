import ConfirmDialog from "@/components/confirm-dialog";
import type { BudgetSwitch } from "./use-budget-switch";

export default function BudgetSwitchDialog({
	change,
	...props
}: {
	change: BudgetSwitch | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onConfirm: () => void;
}) {
	if (!change) return null;
	const { name, toBudget, note } = change;

	return (
		<ConfirmDialog
			{...props}
			title={toBudget ? `Use ${name} in your budget?` : `Track ${name} only?`}
			description={`Its past payments will ${toBudget ? "count too" : "stop counting"}, so your earlier months will change. You can switch it back any time. ${note}`.trim()}
			confirmLabel={toBudget ? "Use in budget" : "Track only"}
			confirmVariant="default"
		/>
	);
}
