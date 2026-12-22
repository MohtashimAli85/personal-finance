import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { capCount } from "@/lib/helper";
import { cn } from "@/lib/tailwindcss/utils";

export function MobileTabLink({
	href,
	label,
	icon: Icon,
	active,
	badge = 0,
	tourId,
}: {
	href: string;
	label: string;
	icon: LucideIcon;
	active: boolean;
	badge?: number;
	tourId?: string;
}) {
	return (
		<Link
			href={href}
			data-tour={tourId}
			className={cn(
				"flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px]",
				active ? "text-foreground" : "text-muted-foreground",
			)}
			aria-current={active ? "page" : undefined}
		>
			<span className="relative">
				<Icon className="size-5" />
				{badge > 0 && (
					<Badge
						variant="destructive"
						className="absolute -top-1.5 -right-3 h-4 min-w-4 px-1 text-[10px] tabular-nums"
					>
						{capCount(badge)}
					</Badge>
				)}
			</span>
			<span>{label}</span>
		</Link>
	);
}
