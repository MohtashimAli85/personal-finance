import {
	Ellipsis,
	LayoutDashboard,
	Plus,
	ReceiptText,
	Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { cn } from "@/lib/tailwindcss/utils";
import { loadBankTransactionsPage } from "@/lib/views/bank-transactions";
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

function isSettingsActive(pathname: string) {
	return (
		pathname.startsWith("/settings") ||
		pathname.startsWith("/bank-transactions") ||
		pathname.startsWith("/goals") ||
		pathname.startsWith("/chat")
	);
}

function usePendingBankCount(pathname: string) {
	const [count, setCount] = useState(0);
	useEffect(() => {
		if (!isSettingsActive(pathname)) return;
		let active = true;
		void loadBankTransactionsPage()
			.then((data) => {
				if (active)
					setCount(
						data.transactions.filter((t) => t.status === "pending").length,
					);
			})
			.catch(() => {});
		return () => {
			active = false;
		};
	}, [pathname]);
	return count;
}

export function MobileTabBar({ onAdd }: { onAdd: () => void }) {
	const { pathname } = useLocation();
	const keyboardOpen = useKeyboardOpen();
	const pendingCount = usePendingBankCount(pathname);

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
					data-tour="quick-add"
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
				<Link
					href="/settings"
					data-tour="more-tab"
					className={cn(
						"relative flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px]",
						isSettingsActive(pathname)
							? "text-foreground"
							: "text-muted-foreground",
					)}
					aria-current={pathname.startsWith("/settings") ? "page" : undefined}
				>
					<span className="relative">
						<Ellipsis className="size-5" />
						{pendingCount > 0 && (
							<span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-destructive" />
						)}
					</span>
					<span>More</span>
				</Link>
			</div>
		</nav>
	);
}
