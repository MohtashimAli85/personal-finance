import Link from "next/link";
import type { ComponentProps } from "react";
import { ExternalLink } from "@/components/external-link";
import { cn } from "@/lib/tailwindcss/utils";
import {
	SETTINGS_ROW_CLASS,
	SettingsRowContent,
	type SettingsRowFields,
} from "./settings-row-content";

export function SettingsLinkRow({
	href,
	external = false,
	className,
	...props
}: Omit<ComponentProps<"a">, "value"> &
	SettingsRowFields & { href: string; external?: boolean }) {
	const { icon, label, value, destructive, ...anchorProps } = props;
	const classes = cn(SETTINGS_ROW_CLASS, className);
	const content = (
		<SettingsRowContent
			icon={icon}
			label={label}
			value={value}
			destructive={destructive}
		/>
	);
	if (external) {
		return (
			<ExternalLink href={href} className={classes} {...anchorProps}>
				{content}
			</ExternalLink>
		);
	}
	return (
		<Link href={href} className={classes} {...anchorProps}>
			{content}
		</Link>
	);
}
