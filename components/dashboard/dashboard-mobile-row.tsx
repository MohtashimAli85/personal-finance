import Link from "next/link";
import type { ReactNode } from "react";

export default function DashboardMobileRow({
	label,
	value,
	note,
	href,
	icon,
	action,
	labelClassName = "text-sm text-muted-foreground",
	tourId,
}: {
	label: string;
	value: ReactNode;
	note?: ReactNode;
	href?: string;
	icon?: ReactNode;
	action?: ReactNode;
	labelClassName?: string;
	tourId?: string;
}) {
	const content = (
		<>
			<div className="flex min-w-0 items-center gap-3">
				{icon}
				<div className="flex min-w-0 flex-col">
					<span className={labelClassName}>{label}</span>
					{note && (
						<span className="text-xs text-muted-foreground">{note}</span>
					)}
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-2">
				<span className="text-base font-semibold tabular-nums">{value}</span>
				{action}
			</div>
		</>
	);
	const className =
		"flex min-h-14 items-center justify-between gap-3 px-4 py-2";
	return href ? (
		<Link href={href} className={className} data-tour={tourId}>
			{content}
		</Link>
	) : (
		<div className={className} data-tour={tourId}>
			{content}
		</div>
	);
}
