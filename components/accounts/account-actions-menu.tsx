"use client";

import { MoreHorizontal } from "lucide-react";
import { DialogTrigger } from "../ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { SidebarMenuAction } from "../ui/sidebar";

export default function AccountActionsMenu({
	name,
	onRename,
	switchLabel,
	onSwitch,
}: {
	name: string;
	onRename: () => void;
	switchLabel: string;
	onSwitch: () => void;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<SidebarMenuAction showOnHover aria-label={`Actions for ${name}`}>
					<MoreHorizontal />
				</SidebarMenuAction>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="right" align="start">
				<DropdownMenuItem onSelect={onRename}>Rename</DropdownMenuItem>
				<DropdownMenuItem onSelect={onSwitch}>{switchLabel}</DropdownMenuItem>
				<DialogTrigger asChild>
					<DropdownMenuItem>Close account</DropdownMenuItem>
				</DialogTrigger>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
