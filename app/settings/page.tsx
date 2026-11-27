import type { Metadata } from "next";
import { connection } from "next/server";
import { localModelStatus } from "@/lib/local-ai/download";
import { getAiKeyStatus, getProfile } from "@/lib/settings";
import SettingsClient from "./settings-client";

export const metadata: Metadata = {
	title: "Settings",
	description: "Your profile for the AI coach, and AI provider keys",
};

export default async function SettingsPage() {
	await connection();
	const [status, profile] = await Promise.all([
		getAiKeyStatus(),
		getProfile(),
	]);
	return (
		<SettingsClient
			status={status}
			profile={profile}
			localModel={localModelStatus()}
		/>
	);
}
