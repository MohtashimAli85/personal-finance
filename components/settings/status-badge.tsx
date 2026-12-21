import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/tailwindcss/utils";

export type StatusTone = "positive" | "muted" | "destructive" | "warning";

const DOT: Record<StatusTone, string> = {
	positive: "bg-positive",
	muted: "bg-muted-foreground",
	destructive: "bg-destructive",
	warning: "bg-warning",
};

const TEXT: Record<StatusTone, string> = {
	positive: "text-positive",
	muted: "",
	destructive: "text-destructive",
	warning: "text-warning",
};

export default function StatusBadge({
	tone,
	children,
}: {
	tone: StatusTone;
	children: ReactNode;
}) {
	return (
		<Badge variant="outline" className={cn("gap-1.5", TEXT[tone])}>
			<span className={cn("size-1.5 rounded-full", DOT[tone])} />
			{children}
		</Badge>
	);
}
