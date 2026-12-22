"use client";

import { ChevronDown, Trash2 } from "lucide-react";
import AccountCombobox from "@/components/accounts/account-combobox";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SHEET_SELECT } from "./transaction-cells";
import type { AccountField } from "./transaction-sheet-fields";

export default function TransactionMoreOptions({
	open,
	onOpenChange,
	account,
	status,
	onDelete,
	deleting,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	account?: AccountField;
	status?: { cleared: boolean; onChange: (cleared: boolean) => void };
	onDelete?: () => void;
	deleting?: boolean;
}) {
	return (
		<Collapsible open={open} onOpenChange={onOpenChange}>
			<CollapsibleTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					className="h-11 px-2 text-muted-foreground"
				>
					More options
					<ChevronDown
						className={
							open ? "rotate-180 transition-transform" : "transition-transform"
						}
					/>
				</Button>
			</CollapsibleTrigger>
			<CollapsibleContent className="flex flex-col gap-4 pt-3">
				{account && (
					<div className="flex flex-col gap-2">
						<Label>Account</Label>
						<AccountCombobox
							value={account.value}
							label={account.label}
							onChange={account.onChange}
							className={SHEET_SELECT}
							showTrigger
						/>
					</div>
				)}
				{status && (
					<div className="flex items-center justify-between gap-3">
						<Label htmlFor="transaction-confirmed">Confirmed by bank</Label>
						<Switch
							id="transaction-confirmed"
							checked={status.cleared}
							onCheckedChange={status.onChange}
						/>
					</div>
				)}
				{onDelete && (
					<Button
						type="button"
						variant="ghost"
						className="h-10 w-fit px-2 text-destructive hover:text-destructive"
						disabled={deleting}
						onClick={onDelete}
					>
						<Trash2 />
						Delete transaction
					</Button>
				)}
			</CollapsibleContent>
		</Collapsible>
	);
}
