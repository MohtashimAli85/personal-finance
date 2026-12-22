import type { ComponentProps } from "react";
import { cn } from "@/lib/tailwindcss/utils";
import {
	SETTINGS_ROW_CLASS,
	SettingsRowContent,
	type SettingsRowFields,
} from "./settings-row-content";

export function SettingsRow({
	className,
	...props
}: Omit<ComponentProps<"button">, "value"> & SettingsRowFields) {
	const { icon, label, value, destructive, ...buttonProps } = props;
	return (
		<button
			type="button"
			className={cn(SETTINGS_ROW_CLASS, className)}
			{...buttonProps}
		>
			<SettingsRowContent
				icon={icon}
				label={label}
				value={value}
				destructive={destructive}
			/>
		</button>
	);
}
