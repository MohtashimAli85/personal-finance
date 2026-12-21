import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocalServerConfig } from "@/lib/ai/local-server";
import { getHouseExcludedCategories } from "@/lib/house-spend-categories";
import { localModelStatus } from "@/lib/local-ai/download";
import { getAiKeyStatus, getProfile } from "@/lib/settings";
import SettingsClient from "../settings-client";

export const metadata: Metadata = {
	title: "Settings",
	description: "Your profile for the AI coach, and AI provider keys",
};

export default async function SettingsPage({
	params,
}: {
	params: Promise<{ section?: string[] }>;
}) {
	await connection();
	const { section } = await params;
	const [status, profile, houseExcludedCategories, localServer] =
		await Promise.all([
			getAiKeyStatus(),
			getProfile(),
			getHouseExcludedCategories(),
			getLocalServerConfig(),
		]);
	return (
		<SettingsClient
			active={section?.[0] ?? "general"}
			status={status}
			profile={profile}
			houseExcludedCategories={houseExcludedCategories}
			localModel={localModelStatus()}
			localServer={localServer}
		/>
	);
}
