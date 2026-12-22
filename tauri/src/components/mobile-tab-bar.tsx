import {
	Ellipsis,
	LayoutDashboard,
	Plus,
	ReceiptText,
	Wallet,
} from "lucide-react";
import { useLocation } from "react-router";
import { useKeyboardOpen } from "../hooks/use-keyboard-open";
import { MobileTabLink } from "./mobile-tab-link";

function isAt(pathname: string, base: string) {
	return pathname === base || pathname.startsWith(`${base}/`);
}

function isTransactionsActive(pathname: string) {
	return (
		isAt(pathname, "/transactions") || isAt(pathname, "/bank-transactions")
	);
}

function isMoreActive(pathname: string) {
	return (
		isAt(pathname, "/settings") ||
		isAt(pathname, "/goals") ||
		isAt(pathname, "/chat")
	);
}

export function MobileTabBar({
	onAdd,
	pendingBankCount,
}: {
	onAdd: () => void;
	pendingBankCount: number;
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
				<MobileTabLink
					href="/"
					label="Dashboard"
					icon={LayoutDashboard}
					active={pathname === "/"}
				/>
				<MobileTabLink
					href="/budget"
					label="Budget"
					icon={Wallet}
					active={isAt(pathname, "/budget")}
				/>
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
				<MobileTabLink
					href="/transactions"
					label="Transactions"
					icon={ReceiptText}
					active={isTransactionsActive(pathname)}
					badge={pendingBankCount}
				/>
				<MobileTabLink
					href="/settings"
					label="More"
					icon={Ellipsis}
					active={isMoreActive(pathname)}
					tourId="more-tab"
				/>
			</div>
		</nav>
	);
}
