"use client";

import { MoreHorizontal } from "lucide-react";
import { useStore } from "@/context/store-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent } from "../ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import CloseAccount from "./close-account";
import RenameAccountForm from "./rename-account-form";
import { useAccountManage } from "./use-account-manage";

export default function AccountManageMenu({
	accountId,
}: {
	accountId: string;
}) {
	const account = useStore((s) => s.accounts.find((a) => a.id === accountId));
	const { renameOpen, setRenameOpen, closeOpen, setCloseOpen, onClosed } =
		useAccountManage();

	if (!account) return null;

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon"
						className="size-11"
						aria-label={`Actions for ${account.name}`}
					>
						<MoreHorizontal />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={() => setRenameOpen(true)}>
						Rename
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => setCloseOpen(true)}>
						Close account
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<Dialog open={renameOpen} onOpenChange={setRenameOpen}>
				<DialogContent>
					<RenameAccountForm
						account={account}
						onDone={() => setRenameOpen(false)}
					/>
				</DialogContent>
			</Dialog>
			<Dialog open={closeOpen} onOpenChange={setCloseOpen}>
				<CloseAccount account={account} onClosed={onClosed} />
			</Dialog>
		</>
	);
}
