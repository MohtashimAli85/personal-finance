import {
	Ellipsis,
	LayoutDashboard,
	Plus,
	ReceiptText,
	Wallet,
} from "lucide-react";
import Link from "next/link";
import { useLocation } from "react-router";
import { cn } from "@/lib/tailwindcss/utils";
import { useKeyboardOpen } from "../hooks/use-keyboard-open";

const tabs = [
	{ href: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
	{ href: "/budget", label: "Budget", icon: Wallet },
] as const;

const trailingTabs = [
	{
		href: "/transactions",
		label: "Transactions",
		icon: ReceiptText,
		exact: true,
	},
] as const;

function isActive(pathname: string, href: string, exact?: boolean) {
	if (exact) return pathname === href;
	return pathname === href || pathname.startsWith(`${href}/`);
}

function isMoreActive(pathname: string) {
	return (
		pathname.startsWith("/bank-transactions") ||
		pathname.startsWith("/goals") ||
		pathname.startsWith("/chat") ||
		pathname.startsWith("/settings")
	);
}

export function MobileTabBar({
	onAdd,
	onMore,
}: {
	onAdd: () => void;
	onMore: () => void;
}) {
	const { pathname } = useLocation();
	const keyboardOpen = useKeyboardOpen();

	if (keyboardOpen) return null;

	return (
		<nav
			aria-label="Mobile navigation"
			className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
			style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
		>
			<div className="grid h-16 grid-cols-5 items-end px-2">
				{tabs.map((tab) => {
					const active = isActive(
						pathname,
						tab.href,
						"exact" in tab && tab.exact,
					);
					const Icon = tab.icon;
					return (
						<Link
							key={tab.href}
							href={tab.href}
							className={cn(
								"flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px]",
								active ? "text-foreground" : "text-muted-foreground",
							)}
							aria-current={active ? "page" : undefined}
						>
							<Icon className="size-5" />
							<span>{tab.label}</span>
						</Link>
					);
				})}
				<button
					type="button"
					onClick={onAdd}
					className="flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px] text-muted-foreground"
					aria-label="Add transaction"
				>
					<span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
						<Plus className="size-5" />
					</span>
					<span className="sr-only">Add</span>
				</button>
				{trailingTabs.map((tab) => {
					const active = isActive(pathname, tab.href, tab.exact);
					const Icon = tab.icon;
					return (
						<Link
							key={tab.href}
							href={tab.href}
							className={cn(
								"flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px]",
								active ? "text-foreground" : "text-muted-foreground",
							)}
							aria-current={active ? "page" : undefined}
						>
							<Icon className="size-5" />
							<span>{tab.label}</span>
						</Link>
					);
				})}
				<button
					type="button"
					onClick={onMore}
					className={cn(
						"flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px]",
						isMoreActive(pathname)
							? "text-foreground"
							: "text-muted-foreground",
					)}
					aria-haspopup="dialog"
				>
					<Ellipsis className="size-5" />
					<span>More</span>
				</button>
			</div>
		</nav>
	);
}
