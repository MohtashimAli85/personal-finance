import {
	AlertCircle,
	ArchiveRestore,
	ArrowDownToLine,
	ChevronRight,
	Coins,
	House,
	Lightbulb,
	type LucideIcon,
	ShieldCheck,
	Sparkles,
	SunMoon,
	Trash2,
	UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useLoaderData, useParams } from "react-router";
import DashboardMobileRow from "@/components/dashboard/dashboard-mobile-row";
import { MobileBackLink } from "@/components/mobile-back-link";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import PageSection from "@/components/page-section";
import AppearanceSetting from "@/components/settings/appearance-setting";
import CloudKeysCard from "@/components/settings/cloud-keys-card";
import HouseSpendSetting from "@/components/settings/house-spend-setting";
import LocalServerCard from "@/components/settings/local-server-card";
import ProfileCard from "@/components/settings/profile-card";
import RegionSetting from "@/components/settings/region-setting";
import { ResetTipsButton } from "@/components/settings/reset-tips-button";
import {
	SETTINGS_GROUPS,
	type SettingsGroupId,
} from "@/components/settings/settings-groups";
import SettingsShell from "@/components/settings/settings-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/tailwindcss/utils";
import { loadSettingsPage, type SettingsPageData } from "@/lib/views/settings";
import BackupRestore from "../components/data-transfer/backup-restore";
import EraseAllData from "../components/data-transfer/erase-all-data";
import ImportFromDesktopApp from "../components/data-transfer/import-from-desktop-app";
import LocalModelCard from "../components/local-model-card";
import { MobileSettingsGoTo } from "../components/mobile-settings-go-to";
import { isAndroid } from "../lib/platform";

export async function loader() {
	return loadSettingsPage();
}

type Section = {
	id: string;
	title: string;
	description: string;
	icon: LucideIcon;
	content: ReactNode;
	destructive?: boolean;
};

const block = (section: Section) => (
	<PageSection title={section.title} description={section.description}>
		{section.content}
	</PageSection>
);

export default function SettingsPage() {
	const { status, profile, houseExcludedCategories, localServer } =
		useLoaderData() as SettingsPageData;
	const { section } = useParams();
	const isMobile = useIsMobile();

	const keyNotice = status.canStore ? (
		<p className="flex items-center gap-2 text-sm text-muted-foreground">
			<ShieldCheck className="size-4 text-positive" />
			Secure storage is available. Keys stay in your device keychain.
		</p>
	) : (
		<Alert className="border-warning/40 text-warning">
			<AlertCircle />
			<AlertTitle>Secure key storage isn&apos;t available</AlertTitle>
			<AlertDescription>
				<p>API keys can&apos;t be stored securely on this device.</p>
			</AlertDescription>
		</Alert>
	);

	const sections = {
		appearance: {
			id: "appearance",
			title: "Appearance",
			description: "System follows your computer's light or dark setting.",
			icon: SunMoon,
			content: <AppearanceSetting />,
		},
		region: {
			id: "region",
			title: "Currency",
			description: "Amounts will show in this currency.",
			icon: Coins,
			content: <RegionSetting />,
		},
		profile: {
			id: "profile",
			title: "Profile",
			description: "What the AI coach knows about you and how it talks to you.",
			icon: UserRound,
			content: <ProfileCard profile={profile} />,
		},
		house: {
			id: "house",
			title: "House spend",
			description:
				"Choose which spending categories count as house running costs.",
			icon: House,
			content: <HouseSpendSetting excluded={houseExcludedCategories} />,
		},
		ai: {
			id: "ai",
			title: "AI",
			description:
				"Keys are stored in your device's secure store and are never shown back on this page.",
			icon: Sparkles,
			content: (
				<>
					<LocalModelCard />
					<CloudKeysCard status={status} notice={keyNotice} />
					{!isAndroid() && <LocalServerCard initial={localServer} />}
				</>
			),
		},
		import: {
			id: "import",
			title: "Import from the desktop app",
			description: "Move your data from the Electron app onto this device.",
			icon: ArrowDownToLine,
			content: <ImportFromDesktopApp />,
		},
		backup: {
			id: "backup",
			title: "Backup and restore",
			description:
				"Encrypted backups you can keep anywhere. Secrets stay in your device's secure store and are not in the backup.",
			icon: ArchiveRestore,
			content: <BackupRestore />,
		},
		erase: {
			id: "erase",
			title: "Erase all data",
			description: "Wipe everything and start fresh.",
			icon: Trash2,
			destructive: true,
			content: <EraseAllData />,
		},
		tips: {
			id: "tips",
			title: "Tips",
			description: "See the guided tips on each screen again.",
			icon: Lightbulb,
			content: <ResetTipsButton />,
		},
	};

	const contents: Record<SettingsGroupId, ReactNode> = {
		general: (
			<>
				{block(sections.appearance)}
				{block(sections.region)}
			</>
		),
		profile: sections.profile.content,
		budget: sections.house.content,
		ai: sections.ai.content,
		data: (
			<>
				{block(sections.backup)}
				{block(sections.import)}
				{block({ ...sections.erase, title: "Danger zone" })}
			</>
		),
	};

	if (!isMobile) {
		const groups = SETTINGS_GROUPS.map((group) => ({
			...group,
			content: contents[group.id],
		}));
		return (
			<SettingsShell
				groups={groups}
				active={section ?? "general"}
				hrefFor={(id) => `/settings/${id}`}
			/>
		);
	}

	const mobileSections = [
		sections.region,
		sections.profile,
		sections.house,
		sections.ai,
		...(isAndroid() ? [] : [sections.import]),
		sections.backup,
		sections.tips,
	];
	const active = [...mobileSections, sections.erase].find(
		(item) => item.id === section,
	);

	const renderRow = (item: Section) => (
		<DashboardMobileRow
			key={item.id}
			label={item.title}
			labelClassName={cn(
				"text-base font-medium",
				item.destructive ? "text-destructive" : "text-foreground",
			)}
			value={null}
			href={`/settings/${item.id}`}
			tourId={`settings-${item.id}`}
			icon={
				<item.icon
					className={cn(
						"size-5",
						item.destructive ? "text-destructive" : "text-muted-foreground",
					)}
				/>
			}
			action={<ChevronRight className="size-4 text-muted-foreground" />}
		/>
	);

	if (active) {
		return (
			<PageContainer className="gap-3">
				<MobileBackLink href="/settings" label="More" />
				<PageHeader title={active.title} description={active.description} />
				{active.content}
			</PageContainer>
		);
	}

	return (
		<PageContainer className="gap-3">
			<PageHeader title="More" />
			<MobileSettingsGoTo />
			<h2 className="px-1 pt-2 text-sm font-medium tracking-wide text-muted-foreground uppercase">
				Settings
			</h2>
			<Card className="gap-0 py-1">{mobileSections.map(renderRow)}</Card>
			<Card className="gap-0 py-1">{renderRow(sections.erase)}</Card>
		</PageContainer>
	);
}
