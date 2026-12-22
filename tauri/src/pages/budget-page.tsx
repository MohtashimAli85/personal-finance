import { useLoaderData } from "react-router";
import BudgetScreen from "@/components/budget/budget-screen";
import {
	type BudgetPageData,
	loadBudgetPage,
	readBudgetViewPrefs,
} from "@/lib/views/budget";
import { cachedPage } from "../lib/page-cache";
import { toSearchParams } from "../lib/search-params";

const NO_PREFS = { initialShowHidden: false, initialCollapsed: {} };

function cookieValue(name: string) {
	const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
	return match ? decodeURIComponent(match[1]) : undefined;
}

export async function loader({ request }: { request: Request }) {
	const searchParams = toSearchParams(request);
	const data = await cachedPage(request.url, () =>
		loadBudgetPage(searchParams, NO_PREFS),
	);
	return { ...data, ...readBudgetViewPrefs(cookieValue) };
}

export default function BudgetPage() {
	const data = useLoaderData() as BudgetPageData;
	return <BudgetScreen {...data} />;
}
