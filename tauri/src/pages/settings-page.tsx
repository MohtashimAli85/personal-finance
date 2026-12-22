import {
	AlertCircle,
	ArchiveRestore,
	ArrowDownToLine,
	Coins,
	House,
	type LucideIcon,
	MessageSquare,
	ShieldCheck,
	Sparkles,
	SunMoon,
	UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useLoaderData, useParams } from "react-router";
import IconTile from "@/components/icon-tile";
import { MobileBackLink } from "@/components/mobile-back-link";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import PageSection from "@/components/page-section";
import AppearanceSetting from "@/components/settings/appearance-setting";
import CloudKeysCard from "@/components/settings/cloud-keys-card";
import CurrencyRow from "@/components/settings/currency-row";
import HouseSpendRow from "@/components/settings/house-spend-row";
import HouseSpendSetting from "@/components/settings/house-spend-setting";
import LocalServerCard from "@/components/settings/local-server-card";
import ProfileCard from "@/components/settings/profile-card";
import RegionSetting from "@/components/settings/region-setting";
import { ResetTipsRow } from "@/components/settings/reset-tips-row";
import {
	SETTINGS_GROUPS,
	type SettingsGroupId,
} from "@/components/settings/settings-groups";
import { SettingsLinkRow } from "@/components/settings/settings-link-row";
import SettingsShell from "@/components/settings/settings-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { FEEDBACK_URL, PRIVACY_POLICY_URL } from "@/lib/privacy-policy";
import { loadSettingsPage, type SettingsPageData } from "@/lib/views/settings";
import BackupRestore from "../components/data-transfer/backup-restore";
import EraseAllData from "../components/data-transfer/erase-all-data";
import EraseAllRow from "../components/data-transfer/erase-all-row";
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
};

const block = (section: Omit<Section, "id" | "icon">) => (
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
		isMobile ? null : (
			<p className="flex items-center gap-2 text-sm text-muted-foreground">
				<ShieldCheck className="size-4 text-positive" />
				Secure storage is available. Keys stay in your device keychain.
			</p>
		)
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
			description:
				"What you write here is stored on this device and sent to your AI service with each coach chat.",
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
				"Save everything to one file, protected by a passphrase. Keep it somewhere safe, like Google Drive.",
			icon: ArchiveRestore,
			content: <BackupRestore />,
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
				{block({
					title: "Danger zone",
					description: "Wipe everything and start fresh.",
					content: <EraseAllData />,
				})}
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

	const mobilePages = [
		sections.profile,
		sections.ai,
		...(isAndroid() ? [] : [sections.import]),
		sections.backup,
	];
	const activePage = mobilePages.find((item) => item.id === section);

	if (activePage) {
		return (
			<PageContainer className="gap-3">
				<MobileBackLink href="/settings" label="More" />
				<PageHeader
					title={activePage.title}
					description={activePage.description}
				/>
				{activePage.content}
			</PageContainer>
		);
	}

	const pageRow = (item: Section) => (
		<SettingsLinkRow
			href={`/settings/${item.id}`}
			label={item.title}
			icon={<IconTile tone="neutral" icon={item.icon} />}
		/>
	);

	return (
		<PageContainer className="gap-3">
			<PageHeader title="More" />
			<MobileSettingsGoTo />
			<h2 className="px-1 pt-2 text-sm font-medium text-muted-foreground">
				Settings
			</h2>
			<Card className="gap-0 py-1">
				<CurrencyRow />
				{pageRow(sections.profile)}
				<HouseSpendRow excluded={houseExcludedCategories} />
				{pageRow(sections.ai)}
				{!isAndroid() && pageRow(sections.import)}
				{pageRow(sections.backup)}
				<ResetTipsRow />
			</Card>
			<Card className="gap-0 py-1">
				<SettingsLinkRow
					href={FEEDBACK_URL}
					external
					label="Send feedback"
					icon={<IconTile tone="neutral" icon={MessageSquare} />}
				/>
				<SettingsLinkRow
					href={PRIVACY_POLICY_URL}
					external
					label="Privacy policy"
					icon={<IconTile tone="neutral" icon={ShieldCheck} />}
				/>
			</Card>
			<Card className="gap-0 py-1">
				<EraseAllRow />
			</Card>
		</PageContainer>
	);
}
