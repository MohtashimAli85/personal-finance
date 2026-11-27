import type { Metadata } from "next";
import { cookies } from "next/headers";
import BudgetScreen from "@/components/budget/budget-screen";
import { loadBudgetPage, readBudgetViewPrefs } from "@/lib/views/budget";

export const metadata: Metadata = {
	title: "Budget",
	description: "Envelope-style monthly budget",
};

export default async function BudgetPage(props: SearchPageProps) {
	const searchParams = await props.searchParams;
	const cookieStore = await cookies();
	const data = await loadBudgetPage(
		searchParams,
		readBudgetViewPrefs((name) => cookieStore.get(name)?.value),
	);
	return <BudgetScreen {...data} />;
}
