import { useLoaderData } from "react-router";
import DashboardScreen from "@/components/dashboard/dashboard-screen";
import {
	type DashboardPageData,
	loadDashboardPage,
} from "@/lib/views/dashboard";
import { cachedPage } from "../lib/page-cache";

export async function loader({ request }: { request: Request }) {
	return cachedPage(request.url, loadDashboardPage);
}

export default function DashboardPage() {
	const data = useLoaderData() as DashboardPageData;
	return <DashboardScreen {...data} />;
}
