"use client";
import { createContext, use } from "react";
import { useCollapsedGroups } from "@/components/budget/use-collapsed-groups";
import { useGroupDrag } from "@/components/budget/use-group-drag";
import { useGroupOrder } from "@/components/budget/use-group-order";
import { useShowHidden } from "@/components/budget/use-show-hidden";

type BudgetTotals = Pick<BudgetView, "budgeted" | "spent" | "balance">;

interface BudgetProviderProps {
	month: string;
	groups: BudgetGroup[];
	totals: BudgetTotals;
	toBudget: number;
	incomeGroup: BudgetView["incomeGroup"];
}

interface BudgetViewPrefs {
	initialShowHidden: boolean;
	initialCollapsed: Record<string, boolean>;
}

type BudgetContextType = Omit<BudgetProviderProps, "groups"> &
	ReturnType<typeof useShowHidden> &
	ReturnType<typeof useCollapsedGroups> &
	ReturnType<typeof useGroupDrag> & {
		orderedGroups: BudgetGroup[];
		reorderGroups: (ids: string[]) => void;
	};

const BudgetContext = createContext<BudgetContextType>({} as BudgetContextType);

export const useBudgetContext = () => use(BudgetContext);

const BudgetProvider = ({
	children,
	groups,
	initialShowHidden,
	initialCollapsed,
	...view
}: BudgetProviderProps & BudgetViewPrefs & { children: React.ReactNode }) => {
	const hidden = useShowHidden(initialShowHidden);
	const collapsed = useCollapsedGroups(initialCollapsed);
	const order = useGroupOrder(groups);
	const drag = useGroupDrag(order);

	return (
		<BudgetContext.Provider
			value={{
				...view,
				...hidden,
				...collapsed,
				...drag,
				orderedGroups: order.orderedGroups,
				reorderGroups: order.reorder,
			}}
		>
			{children}
		</BudgetContext.Provider>
	);
};

export default BudgetProvider;
