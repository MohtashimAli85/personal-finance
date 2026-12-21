"use client";

import { toast } from "sonner";
import { createStarterBudget } from "@/app/actions/budget/mutations";
import { useServerAction } from "@/hooks/use-server-action";

export function useStarterBudget() {
	const { isPending, run } = useServerAction();
	return {
		isPending,
		addSuggested: () =>
			run(
				() => createStarterBudget({}),
				(result) =>
					result.payload?.created
						? toast.success("Added suggested categories")
						: toast.info(
								"Your budget already has expense categories, so no suggestions were added.",
							),
			),
	};
}
