"use client";

import {
	ChevronRight,
	Landmark,
	Mail,
	MessageSquare,
	Plus,
	Sparkles,
	Target,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useLocation } from "react-router";
import AddAccount from "@/components/accounts/add-account";
import { Money } from "@/components/money";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useStore } from "@/context/store-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { usePendingBankCount } from "../hooks/use-pending-bank-count";
import { isAndroid } from "../lib/platform";

function Row({
	href,
	icon: Icon,
	label,
	badge,
}: {
	href: string;
	icon: typeof Mail;
	label: string;
	badge?: number;
}) {
	return (
		<Link
			href={href}
			className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm"
		>
			<Icon className="size-5 text-muted-foreground" />
			<span className="flex-1 font-medium">{label}</span>
			{badge ? (
				<Badge variant="secondary" className="tabular-nums">
					{badge}
				</Badge>
			) : null}
			<ChevronRight className="size-4 text-muted-foreground" />
		</Link>
	);
}

export function MobileSettingsGoTo() {
	const isMobile = useIsMobile();
	const accounts = useStore((s) => s.accounts.filter((a) => !a.closed_at));
	const { hidden, toggle } = usePrivacyMode();
	const { theme, setTheme } = useTheme();
	const { pathname } = useLocation();
	const pendingCount = usePendingBankCount(isMobile ? pathname : null);

	if (!isMobile) return null;

	const destinations = [
		{
			href: "/bank-transactions",
			label: "Bank transactions",
			icon: isAndroid() ? MessageSquare : Mail,
			badge: pendingCount,
		},
		{ href: "/goals", label: "Goals", icon: Target },
		{ href: "/chat", label: "AI Coach", icon: Sparkles },
	];

	return (
		<section
			data-mobile-settings-go-to
			className="overflow-hidden rounded-xl border bg-card"
		>
			<div className="divide-y" data-tour="more-go-to">
				{destinations.map((item) => (
					<Row
						key={item.href}
						href={item.href}
						icon={item.icon}
						label={item.label}
						badge={item.badge}
					/>
				))}
			</div>
			<div
				data-tour="more-accounts"
				className="border-t px-4 pt-4 pb-2 text-sm font-medium tracking-wide text-muted-foreground uppercase md:text-xs"
			>
				Accounts
			</div>
			<div className="divide-y border-t">
				{accounts.map((account) => (
					<Link
						key={account.id}
						href={`/transactions/${account.id}`}
						className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm"
					>
						<Landmark className="size-5 text-muted-foreground" />
						<span className="min-w-0 flex-1 truncate font-medium">
							{account.name}
						</span>
						<Money
							value={account.balance}
							className="shrink-0 text-sm text-muted-foreground"
						/>
						<ChevronRight className="size-4 text-muted-foreground" />
					</Link>
				))}
				<AddAccount
					trigger={
						<button
							type="button"
							className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm"
						>
							<Plus className="size-5 text-muted-foreground" />
							<span className="flex-1 font-medium">Add account</span>
							<ChevronRight className="size-4 text-muted-foreground" />
						</button>
					}
				/>
			</div>
			<div className="divide-y border-t">
				<label
					htmlFor="mobile-hide-amounts"
					data-tour="more-hide-amounts"
					className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm"
				>
					<span className="flex-1 font-medium">Hide amounts</span>
					<Switch
						id="mobile-hide-amounts"
						checked={hidden}
						onCheckedChange={toggle}
					/>
				</label>
				<div className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm">
					<span className="flex-1 font-medium">Theme</span>
					<ToggleGroup
						type="single"
						value={theme}
						onValueChange={(value) => value && setTheme(value)}
						spacing={0}
						variant="outline"
						size="sm"
						className="h-11"
					>
						<ToggleGroupItem
							value="light"
							aria-label="Light theme"
							className="h-11 min-h-11 px-3"
						>
							Light
						</ToggleGroupItem>
						<ToggleGroupItem
							value="dark"
							aria-label="Dark theme"
							className="h-11 min-h-11 px-3"
						>
							Dark
						</ToggleGroupItem>
						<ToggleGroupItem
							value="system"
							aria-label="System theme"
							className="h-11 min-h-11 px-3"
						>
							System
						</ToggleGroupItem>
					</ToggleGroup>
				</div>
			</div>
		</section>
	);
}
