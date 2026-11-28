import { AlertCircle, ShieldCheck } from "lucide-react";
import { useLoaderData } from "react-router";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import PageSection from "@/components/page-section";
import AddKeyCard from "@/components/settings/add-key-card";
import AppearanceSetting from "@/components/settings/appearance-setting";
import ProfileCard from "@/components/settings/profile-card";
import ProviderCard from "@/components/settings/provider-card";
import { PROVIDERS } from "@/components/settings/providers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
	const isMobile = useIsMobile();

	return (
		<PageContainer className="max-w-2xl gap-10">
			<PageHeader title="Settings" />
			<MobileSettingsGoTo />

			{!isMobile && (
				<PageSection
					title="Appearance"
					description="System follows your computer's light or dark setting."
				>
					<AppearanceSetting />
				</PageSection>
			)}

			<PageSection
				title="Profile"
				description="What the AI coach knows about you and how it talks to you."
			>
				<ProfileCard profile={profile} />
			</PageSection>

			<PageSection
				title="House spend"
				description="Choose which spending categories count as house running costs."
			>
				<HouseSpendDialog excluded={houseExcludedCategories} />
			</PageSection>

			<PageSection
				title="AI providers"
				description="Keys are stored in your device's secure store and are never shown back on this page."
			>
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
						canTest={false}
					/>
				))}
				<LocalModelCard />
			</PageSection>

			<PageSection
				title="Import from the desktop app"
				description="Move your data from the Electron app onto this device."
			>
				<ImportFromDesktopApp />
			</PageSection>

			<PageSection
				title="Backup and restore"
				description="Encrypted backups you can keep anywhere. Secrets stay in your device's secure store and are not in the backup."
			>
				<BackupRestore />
			</PageSection>

			<PageSection
				title="Erase all data"
				description="Wipe everything and start fresh."
			>
				<EraseAllData />
			</PageSection>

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
		</PageContainer>
	);
}
