import {
	Database,
	House,
	type LucideIcon,
	SlidersHorizontal,
	Sparkles,
	UserRound,
} from "lucide-react";
import type { ReactNode } from "react";

export type SettingsGroupId = "general" | "profile" | "budget" | "ai" | "data";

export type SettingsGroupMeta = {
	id: SettingsGroupId;
	label: string;
	icon: LucideIcon;
	description: string;
};

export type SettingsGroup = SettingsGroupMeta & { content: ReactNode };

export const SETTINGS_GROUPS: SettingsGroupMeta[] = [
	{
		id: "general",
		label: "General",
		icon: SlidersHorizontal,
		description: "Theme and currency.",
	},
	{
		id: "profile",
		label: "Profile",
		icon: UserRound,
		description:
			"What you write here is stored on this device and sent to your AI service with each coach chat.",
	},
	{
		id: "budget",
		label: "Budget",
		icon: House,
		description:
			"Choose which spending categories count as house running costs.",
	},
	{
		id: "ai",
		label: "AI coach",
		icon: Sparkles,
		description:
			"Cloud keys, a model on this computer, and the on-device model.",
	},
	{
		id: "data",
		label: "Data",
		icon: Database,
		description: "Back up, restore, import or erase your data.",
	},
];
