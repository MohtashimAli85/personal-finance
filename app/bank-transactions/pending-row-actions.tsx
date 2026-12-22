import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";

export default function PendingRowActions({
	disabled,
	onAccept,
	onReject,
}: {
	disabled: boolean;
	onAccept: () => void;
	onReject: () => void;
}) {
	const actions = [
		{
			label: "Add",
			tooltip: "Add to budget",
			icon: Check,
			variant: "default" as const,
			onClick: onAccept,
		},
		{
			label: "Remove",
			tooltip: "Remove",
			icon: X,
			variant: "outline" as const,
			onClick: onReject,
		},
	];

	return (
		<div className="flex w-full gap-2 md:w-auto md:gap-1">
			{actions.map((action) => (
				<Tooltip key={action.label}>
					<TooltipTrigger asChild>
						<Button
							variant={action.variant}
							size="icon-sm"
							aria-label={action.label}
							disabled={disabled}
							onClick={action.onClick}
							className="max-md:h-11 max-md:w-auto max-md:flex-1 max-md:gap-1.5 max-md:px-3"
						>
							<action.icon />
							<span className="hidden max-md:inline">{action.label}</span>
						</Button>
					</TooltipTrigger>
					<TooltipContent>{action.tooltip}</TooltipContent>
				</Tooltip>
			))}
		</div>
	);
}
