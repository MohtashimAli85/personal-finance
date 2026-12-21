"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/tailwindcss/utils";

export default function DashboardChartsSection({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: React.ReactNode;
}) {
	const [open, setOpen] = useState(false);

	return (
		<Collapsible
			open={open}
			onOpenChange={setOpen}
			className="flex flex-col gap-3"
		>
			<Card className="gap-0 py-0">
				<CollapsibleTrigger className="flex min-h-14 w-full items-center justify-between gap-2 px-4 py-3 text-left">
					<span className="text-base font-semibold">{title}</span>
					<ChevronDown
						className={cn(
							"size-4 text-muted-foreground transition-transform",
							open && "rotate-180",
						)}
					/>
				</CollapsibleTrigger>
			</Card>
			<CollapsibleContent className="flex flex-col gap-3">
				<div className="text-sm text-muted-foreground">{description}</div>
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}
