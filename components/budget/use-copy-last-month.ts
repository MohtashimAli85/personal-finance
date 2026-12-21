"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	copyPreviousMonthBudget,
	previousMonthHasBudget,
} from "@/app/actions/budget/mutations";
import { useBudgetContext } from "@/context/budget-context";
import { useServerAction } from "@/hooks/use-server-action";

export function useCopyLastMonth() {
	const { month } = useBudgetContext();
	const [hasLastMonth, setHasLastMonth] = useState(false);
	const { isPending, run } = useServerAction();

	useEffect(() => {
		let current = true;
		void previousMonthHasBudget(month).then((has) => {
			if (current) setHasLastMonth(has);
		});
		return () => {
			current = false;
		};
	}, [month]);

	const copyLastMonth = () =>
		run(
			() => copyPreviousMonthBudget(month),
			(result) => {
				const copied = Number(result.payload?.copied ?? 0);
				if (copied > 0) toast.success(`Copied ${copied} categories`);
				else toast.info("Nothing to copy");
			},
		);

	return { hasLastMonth, isPending, copyLastMonth };
}
