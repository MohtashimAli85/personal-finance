import { getHouseExcludedCategories } from "@/lib/house-spend-categories";
import { getAiKeyStatus, getProfile } from "@/lib/settings";

export type SettingsPageData = {
	status: Awaited<ReturnType<typeof getAiKeyStatus>>;
	profile: Awaited<ReturnType<typeof getProfile>>;
	houseExcludedCategories: string[];
};

export async function loadSettingsPage(): Promise<SettingsPageData> {
	const [status, profile, houseExcludedCategories] = await Promise.all([
		getAiKeyStatus(),
		getProfile(),
		getHouseExcludedCategories(),
	]);
	return { status, profile, houseExcludedCategories };
}
