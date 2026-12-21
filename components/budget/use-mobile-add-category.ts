"use client";

import { useState } from "react";
import {
	createBudgetCategory,
	setBudgetedAmount,
} from "@/app/actions/budget/mutations";
import { useBudgetContext } from "@/context/budget-context";
import { useServerAction } from "@/hooks/use-server-action";
import { toastOnError } from "@/lib/action-result";
import { defaultExpenseGroupId } from "./default-expense-group";

export function useMobileAddCategory(open: boolean, groupId: string | null) {
	const { orderedGroups, month } = useBudgetContext();
	const [name, setName] = useState("");
	const [amount, setAmount] = useState("");
	const [selectedGroupId, setSelectedGroupId] = useState("");
	const [changingGroup, setChangingGroup] = useState(false);
	const [prevOpen, setPrevOpen] = useState(open);
	const { isPending, run } = useServerAction();

	if (open !== prevOpen) {
		setPrevOpen(open);
		if (open) {
			setName("");
			setAmount("");
			setChangingGroup(false);
			setSelectedGroupId(groupId ?? defaultExpenseGroupId(orderedGroups));
		}
	}

	const selectedGroupName =
		orderedGroups.find((group) => group.id === selectedGroupId)?.name ?? "";

	const selectGroup = (id: string) => {
		setSelectedGroupId(id);
		setChangingGroup(false);
	};

	const submit = (onDone: () => void) =>
		run(
			() =>
				createBudgetCategory({
					groupId: selectedGroupId,
					name: name.trim(),
				}),
			(result) => {
				const categoryId = String(result.payload?.id ?? "");
				if (Number(amount || 0) > 0) {
					void toastOnError(
						setBudgetedAmount({ categoryId, month, amount: amount || 0 }),
					);
				}
				onDone();
			},
		);

	return {
		name,
		setName,
		amount,
		setAmount,
		selectedGroupId,
		selectedGroupName,
		selectGroup,
		changingGroup,
		setChangingGroup,
		isPending,
		canSubmit: !isPending && Boolean(name.trim()) && Boolean(selectedGroupId),
		submit,
	};
}
