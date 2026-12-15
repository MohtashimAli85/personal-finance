import {
	AlertCircle,
	ArrowLeft,
	ChevronRight,
	ShieldCheck,
} from "lucide-react";
import { Link, useLoaderData, useParams } from "react-router";
import DashboardMobileRow from "@/components/dashboard/dashboard-mobile-row";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import PageSection from "@/components/page-section";
import AddKeyCard from "@/components/settings/add-key-card";
import AppearanceSetting from "@/components/settings/appearance-setting";
import ProfileCard from "@/components/settings/profile-card";
import ProviderCard from "@/components/settings/provider-card";
import { PROVIDERS } from "@/components/settings/providers";
import RegionSetting from "@/components/settings/region-setting";
import { ResetTipsButton } from "@/components/settings/reset-tips-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { loadSettingsPage, type SettingsPageData } from "@/lib/views/settings";
import BackupRestore from "../components/data-transfer/backup-restore";
import EraseAllData from "../components/data-transfer/erase-all-data";
import ImportFromDesktopApp from "../components/data-transfer/import-from-desktop-app";
import LocalModelCard from "../components/local-model-card";
import { MobileSettingsGoTo } from "../components/mobile-settings-go-to";

export async function loader() {
	return loadSettingsPage();
}

export default function SettingsPage() {
	const { status, profile, houseExcludedCategories } =
		useLoaderData() as SettingsPageData;
	const { section } = useParams();
	const isMobile = useIsMobile();

	const sections = [
		{
			id: "region",
			title: "Region and currency",
			description: "Sets the currency and how numbers are grouped.",
			content: <RegionSetting />,
		},
		{
			id: "profile",
			title: "Profile",
			description: "What the AI coach knows about you and how it talks to you.",
			content: <ProfileCard profile={profile} />,
		},
		{
			id: "house",
			title: "House spend",
			description:
				"Choose which spending categories count as house running costs.",
			content: <HouseSpendDialog excluded={houseExcludedCategories} />,
		},
		{
			id: "ai",
			title: "AI providers",
			description:
				"Keys are stored in your device's secure store and are never shown back on this page.",
			content: (
				<>
					{status.canStore ? (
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
					)}
					<AddKeyCard canStore={status.canStore} />
					{PROVIDERS.map((provider) => (
						<ProviderCard
							key={provider.id}
							provider={provider}
							source={status.providers[provider.id]}
						/>
					))}
					<LocalModelCard />
				</>
			),
		},
		{
			id: "import",
			title: "Import from the desktop app",
			description: "Move your data from the Electron app onto this device.",
			content: <ImportFromDesktopApp />,
		},
		{
			id: "backup",
			title: "Backup and restore",
			description:
				"Encrypted backups you can keep anywhere. Secrets stay in your device's secure store and are not in the backup.",
			content: <BackupRestore />,
		},
		{
			id: "erase",
			title: "Erase all data",
			description: "Wipe everything and start fresh.",
			content: <EraseAllData />,
		},
		...(isMobile
			? [
					{
						id: "tips",
						title: "Tips",
						description: "See the guided tips on each screen again.",
						content: <ResetTipsButton />,
					},
				]
			: []),
	];

	const laterStep = (
		<Alert>
			<AlertCircle />
			<AlertTitle>Coming in a later step</AlertTitle>
			<AlertDescription>
				<p>
					Actual Budget import needs Node-only code (zip, raw better-sqlite3)
					and is not available in this app yet.
				</p>
			</AlertDescription>
		</Alert>
	);

	if (!isMobile) {
		return (
			<PageContainer className="max-w-2xl gap-10">
				<PageHeader title="Settings" />
				<PageSection
					title="Appearance"
					description="System follows your computer's light or dark setting."
				>
					<AppearanceSetting />
				</PageSection>
				{sections.map((item) => (
					<PageSection
						key={item.id}
						title={item.title}
						description={item.description}
					>
						{item.content}
					</PageSection>
				))}
				{laterStep}
			</PageContainer>
		);
	}

	const active = sections.find((item) => item.id === section);

	if (active) {
		return (
			<PageContainer className="gap-3">
				<Link
					to="/settings"
					className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
				>
					<ArrowLeft className="size-4" />
					More
				</Link>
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
			<Card className="gap-0 py-1">
				{sections.map((item) => (
					<DashboardMobileRow
						key={item.id}
						label={item.title}
						labelClassName="text-base font-medium text-foreground"
						value={null}
						href={`/settings/${item.id}`}
						tourId={`settings-${item.id}`}
						action={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				))}
			</Card>
			{laterStep}
		</PageContainer>
	);
}
