import {
	getLocalServerConfig,
	type LocalServerConfig,
} from "@/lib/ai/local-server";
import { getHouseExcludedCategories } from "@/lib/house-spend-categories";
import { getAiKeyStatus, getProfile } from "@/lib/settings";

export type SettingsPageData = {
	status: Awaited<ReturnType<typeof getAiKeyStatus>>;
	profile: Awaited<ReturnType<typeof getProfile>>;
	houseExcludedCategories: string[];
	localServer: LocalServerConfig | null;
};

export async function loadSettingsPage(): Promise<SettingsPageData> {
	const [status, profile, houseExcludedCategories, localServer] =
		await Promise.all([
			getAiKeyStatus(),
			getProfile(),
			getHouseExcludedCategories(),
			getLocalServerConfig(),
		]);
	return { status, profile, houseExcludedCategories, localServer };
}
