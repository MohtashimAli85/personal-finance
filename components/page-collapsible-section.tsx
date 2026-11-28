"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import PageSection from "@/components/page-section";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/tailwindcss/utils";

export default function PageCollapsibleSection({
	title,
	description,
	defaultOpen = false,
	children,
}: {
	title: string;
	description?: React.ReactNode;
	defaultOpen?: boolean;
	children: React.ReactNode;
}) {
	const isMobile = useIsMobile();
	const [open, setOpen] = useState(defaultOpen);

	if (!isMobile) {
		return (
			<PageSection title={title} description={description}>
				{children}
			</PageSection>
		);
	}

	return (
		<Collapsible
			open={open}
			onOpenChange={setOpen}
			className="flex flex-col gap-2"
		>
			<CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-0 py-2 text-left">
				<span className="text-base font-semibold">{title}</span>
				<ChevronDown
					className={cn(
						"size-4 text-muted-foreground transition-transform",
						open && "rotate-180",
					)}
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="flex flex-col gap-3">
				{description && (
					<div className="text-sm text-muted-foreground">{description}</div>
				)}
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}
