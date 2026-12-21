"use client";

import { AlertCircle, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import PageSection from "@/components/page-section";
import ActualImportCard from "@/components/settings/actual-import-card";
import AppearanceSetting from "@/components/settings/appearance-setting";
import BackupCard from "@/components/settings/backup-card";
import CloudKeysCard from "@/components/settings/cloud-keys-card";
import EraseDataCard from "@/components/settings/erase-data-card";
import HouseSpendSetting from "@/components/settings/house-spend-setting";
import LocalServerCard from "@/components/settings/local-server-card";
import ProfileCard from "@/components/settings/profile-card";
import RegionSetting from "@/components/settings/region-setting";
import {
	SETTINGS_GROUPS,
	type SettingsGroupId,
} from "@/components/settings/settings-groups";
import SettingsShell from "@/components/settings/settings-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { LocalServerConfig } from "@/lib/ai/local-server";
import type { LocalModelStatus } from "@/lib/local-ai/download";
import type { Profile } from "@/lib/profile-schema";
import type { AiKeyStatus } from "@/lib/settings";
import LocalModelCard from "./local-model-card";

export default function SettingsClient({
	active,
	status,
	profile,
	houseExcludedCategories,
	localModel,
	localServer,
}: {
	active: string;
	status: AiKeyStatus;
	profile: Profile;
	houseExcludedCategories: string[];
	localModel: LocalModelStatus;
	localServer: LocalServerConfig | null;
}) {
	const keyNotice = status.canStore ? (
		<p className="flex items-center gap-2 text-sm text-muted-foreground">
			<ShieldCheck className="size-4 text-positive" />
			Encryption is set up. Keys are stored with AES-256-GCM.
		</p>
	) : (
		<Alert className="border-warning/40 text-warning">
			<AlertCircle />
			<AlertTitle>Secure key storage isn&apos;t available</AlertTitle>
			<AlertDescription>
				<p>
					No encryption key is configured, so API keys can&apos;t be saved here.
					On a self-hosted server, set{" "}
					<code className="font-mono">APP_SECRET_KEY</code> (generate one with{" "}
					<code className="font-mono">openssl rand -hex 32</code>) and restart.
					Alternatively set <code className="font-mono">GROQ_API_KEY</code> /{" "}
					<code className="font-mono">GEMINI_API_KEY</code> /{" "}
					<code className="font-mono">ANTHROPIC_API_KEY</code> /{" "}
					<code className="font-mono">OPENAI_API_KEY</code> directly.
				</p>
			</AlertDescription>
		</Alert>
	);

	const contents: Record<SettingsGroupId, ReactNode> = {
		general: (
			<>
				<PageSection
					title="Appearance"
					description="System follows your computer's light or dark setting."
				>
					<AppearanceSetting />
				</PageSection>
				<PageSection
					title="Currency"
					description="Amounts will show in this currency."
				>
					<RegionSetting />
				</PageSection>
			</>
		),
		profile: <ProfileCard profile={profile} />,
		budget: <HouseSpendSetting excluded={houseExcludedCategories} />,
		ai: (
			<>
				<CloudKeysCard status={status} notice={keyNotice} />
				<LocalServerCard initial={localServer} />
				<LocalModelCard initial={localModel} />
			</>
		),
		data: (
			<>
				<PageSection
					title="Your data"
					description="Back up everything to a file, restore a backup, or move over from Actual Budget."
				>
					<BackupCard />
					<ActualImportCard />
				</PageSection>
				<PageSection
					title="Danger zone"
					description="Start over with an empty app."
				>
					<EraseDataCard />
				</PageSection>
			</>
		),
	};

	const groups = SETTINGS_GROUPS.map((group) => ({
		...group,
		content: contents[group.id],
	}));

	return (
		<SettingsShell
			groups={groups}
			active={active}
			hrefFor={(id) => `/settings/${id}`}
		/>
	);
}
