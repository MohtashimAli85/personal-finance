import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/tailwindcss/utils";

export const SETTINGS_ROW_CLASS =
	"flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left";

export type SettingsRowFields = {
	icon: ReactNode;
	label: string;
	value?: ReactNode;
	destructive?: boolean;
};

export function SettingsRowContent({
	icon,
	label,
	value,
	destructive,
}: SettingsRowFields) {
	return (
		<>
			<span className="flex min-w-0 items-center gap-3">
				{icon}
				<span
					className={cn(
						"text-base font-medium",
						destructive ? "text-destructive" : "text-foreground",
					)}
				>
					{label}
				</span>
			</span>
			<span className="flex shrink-0 items-center gap-2">
				{value != null && (
					<span className="text-sm text-muted-foreground">{value}</span>
				)}
				<ChevronRight className="size-4 text-muted-foreground" />
			</span>
		</>
	);
}
