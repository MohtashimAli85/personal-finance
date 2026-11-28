"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useStore } from "@/context/store-context";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export default function TransactionAccountSwitcherSheet({
	open,
	onOpenChange,
	accountId,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	accountId?: string;
}) {
	const accounts = useStore((s) => s.accounts.filter((a) => !a.closed_at));
	const router = useRouter();
	const navigatingRef = useRef(false);
	useEffect(() => {
		if (open) navigatingRef.current = false;
	}, [open]);
	useBackClose(open, () => onOpenChange(false), {
		skipHistoryPop: () => navigatingRef.current,
	});

	const go = (href: string) => {
		navigatingRef.current = true;
		onOpenChange(false);
		router.push(href);
	};

	const total = accounts.reduce((sum, account) => sum + account.balance, 0);

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="max-h-[85svh] md:hidden">
				<DrawerHeader>
					<DrawerTitle>Accounts</DrawerTitle>
					<DrawerDescription>Choose which account to view.</DrawerDescription>
				</DrawerHeader>
				<div className="flex flex-col gap-1 overflow-y-auto px-4 pb-4">
					<Button
						variant={!accountId ? "secondary" : "ghost"}
						className={cn(
							"h-11 min-h-11 justify-between px-3",
							!accountId && "font-medium",
						)}
						onClick={() => go("/transactions")}
					>
						<span>All accounts</span>
						<Money value={total} className="text-sm text-muted-foreground" />
					</Button>
					{accounts.map((account) => (
						<Button
							key={account.id}
							variant={accountId === account.id ? "secondary" : "ghost"}
							className={cn(
								"h-11 min-h-11 justify-between px-3",
								accountId === account.id && "font-medium",
							)}
							onClick={() => go(`/transactions/${account.id}`)}
						>
							<span className="truncate">{account.name}</span>
							<Money
								value={account.balance}
								className="shrink-0 text-sm text-muted-foreground"
							/>
						</Button>
					))}
				</div>
			</DrawerContent>
		</Drawer>
	);
}
