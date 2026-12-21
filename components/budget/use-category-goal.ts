import { useEffect, useState } from "react";
import { getCategoryGoal } from "@/app/actions/budget/mutations";

type LoadedGoal = { categoryId: string; name: string | null };

export function useCategoryGoal(categoryId: string, open: boolean) {
	const [loaded, setLoaded] = useState<LoadedGoal | null>(null);

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		getCategoryGoal(categoryId).then((name) => {
			if (!cancelled) setLoaded({ categoryId, name });
		});
		return () => {
			cancelled = true;
		};
	}, [categoryId, open]);

	const current = loaded?.categoryId === categoryId ? loaded : null;
	return { goalName: current?.name ?? null, loading: current === null };
}
