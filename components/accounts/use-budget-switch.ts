"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
	getBudgetSwitchInfo,
	setAccountType,
} from "@/app/actions/accounts/mutations";
import { useServerAction } from "@/hooks/use-server-action";
import { plural } from "@/lib/helper";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export const budgetSwitchLabel = (account: Account) =>
	account.account_type === "off_budget" ? "Use in budget" : "Track only";

export interface BudgetSwitch {
	id: string;
	name: string;
	toBudget: boolean;
	note: string;
}

export function useBudgetSwitch() {
	const [change, setChange] = useState<BudgetSwitch | null>(null);
	const [confirming, setConfirming] = useState(false);
	const { run } = useServerAction();
	useBackClose(confirming, () => setConfirming(false));

	const apply = ({ id, name, toBudget, note }: BudgetSwitch) =>
		run(
			() =>
				setAccountType({
					id,
					accountType: toBudget ? "on_budget" : "off_budget",
				}),
			() =>
				toast.success(
					toBudget
						? `${name} is now in your budget. ${note}`.trim()
						: `${name} is now track only.`,
				),
		);

	const request = async (account: Account) => {
		const toBudget = account.account_type === "off_budget";
		const { earlier, uncategorized } = await getBudgetSwitchInfo(account.id);
		const next = {
			id: account.id,
			name: account.name,
			toBudget,
			note:
				toBudget && uncategorized > 0
					? `${plural(uncategorized, "payment")} ${uncategorized === 1 ? "needs" : "need"} a category.`
					: "",
		};
		if (earlier === 0) return apply(next);
		setChange(next);
		setConfirming(true);
	};

	const confirm = () => {
		if (change) apply(change);
	};

	return {
		request,
		dialog: {
			change,
			open: confirming,
			onOpenChange: setConfirming,
			onConfirm: confirm,
		},
	};
}
