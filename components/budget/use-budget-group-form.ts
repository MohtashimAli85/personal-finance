"use client";

import { useState } from "react";
import { renameBudgetGroup } from "@/app/actions/budget/mutations";
import { useServerAction } from "@/hooks/use-server-action";

export function useBudgetGroupForm(group: BudgetGroup, onRenamed: () => void) {
	const [name, setName] = useState(group.name);
	const { isPending, run } = useServerAction();

	const rename = () => {
		const trimmed = name.trim();
		if (!trimmed || trimmed === group.name) return;
		run(
			() => renameBudgetGroup({ groupId: group.id, name: trimmed }),
			onRenamed,
		);
	};

	return { name, setName, rename, isPending };
}
