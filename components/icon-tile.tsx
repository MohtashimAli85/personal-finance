import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CategoryTone } from "@/lib/category-visual";
import { cn } from "@/lib/tailwindcss/utils";
import { TONE_CLASS } from "./note-tone-classes";

export default function IconTile({
	tone,
	icon: Icon,
	children,
	className,
}: {
	tone: CategoryTone;
	icon?: LucideIcon;
	children?: ReactNode;
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"flex size-9 shrink-0 items-center justify-center rounded-lg",
				TONE_CLASS[tone].tile,
				className,
			)}
		>
			{Icon ? <Icon className="size-4.5" /> : children}
		</span>
	);
}
