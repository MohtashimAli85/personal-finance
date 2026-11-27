import { useLoaderData } from "react-router";
import BudgetScreen from "@/components/budget/budget-screen";
import {
	type BudgetPageData,
	loadBudgetPage,
	readBudgetViewPrefs,
} from "@/lib/views/budget";

function toSearchParams(request: Request): SearchParams {
	const url = new URL(request.url);
	const params: SearchParams = {};
	for (const [key, value] of url.searchParams.entries()) {
		params[key] = value;
	}
	return params;
}

function cookieValue(name: string) {
	const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
	return match ? decodeURIComponent(match[1]) : undefined;
}

export async function loader({ request }: { request: Request }) {
	return loadBudgetPage(
		toSearchParams(request),
		readBudgetViewPrefs(cookieValue),
	);
}

export default function BudgetPage() {
	const data = useLoaderData() as BudgetPageData;
	return <BudgetScreen {...data} />;
}
