"use client";

import {
	ChevronRight,
	Eye,
	EyeOff,
	Landmark,
	Plus,
	Sparkles,
	SunMoon,
	Target,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import AddAccount from "@/components/accounts/add-account";
import IconTile from "@/components/icon-tile";
import { Money } from "@/components/money";
import { SettingsLinkRow } from "@/components/settings/settings-link-row";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useStore } from "@/context/store-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";

export function MobileSettingsGoTo() {
	const isMobile = useIsMobile();
	const accounts = useStore((s) => s.accounts.filter((a) => !a.closed_at));
	const { hidden, toggle } = usePrivacyMode();
	const { theme, setTheme } = useTheme();

	if (!isMobile) return null;

	const destinations = [
		{ href: "/goals", label: "Goals", icon: Target, tone: "mustard" as const },
		{
			href: "/chat",
			label: "AI Coach",
			icon: Sparkles,
			tone: "purple" as const,
		},
	];

	return (
		<section
			data-mobile-settings-go-to
			className="overflow-hidden rounded-xl border bg-card"
		>
			<div className="divide-y" data-tour="more-go-to">
				{destinations.map((item) => (
					<SettingsLinkRow
						key={item.href}
						href={item.href}
						icon={<IconTile tone={item.tone} icon={item.icon} />}
						label={item.label}
					/>
				))}
			</div>
			<div
				data-tour="more-accounts"
				className="border-t px-4 pt-4 pb-2 text-sm font-medium text-muted-foreground"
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
						<IconTile tone="blue" icon={Landmark} />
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
							<IconTile tone="neutral" icon={Plus} />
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
					<IconTile tone="neutral" icon={hidden ? EyeOff : Eye} />
					<span className="flex-1 font-medium">Hide amounts</span>
					<Switch
						id="mobile-hide-amounts"
						checked={hidden}
						onCheckedChange={toggle}
					/>
				</label>
				<div className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm">
					<IconTile tone="neutral" icon={SunMoon} />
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
