"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DraftRemoveButton({
	name,
	disabled,
	onClick,
}: {
	name: string;
	disabled: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon-sm"
			aria-label={`Remove ${name}`}
			className="shrink-0 max-md:size-11"
			disabled={disabled}
			onClick={onClick}
		>
			<X />
		</Button>
	);
}
