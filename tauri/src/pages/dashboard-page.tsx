import { useLoaderData } from "react-router";
import DashboardScreen from "@/components/dashboard/dashboard-screen";
import {
	type DashboardPageData,
	loadDashboardPage,
} from "@/lib/views/dashboard";

export async function loader() {
	return loadDashboardPage();
}

export default function DashboardPage() {
	const data = useLoaderData() as DashboardPageData;
	return <DashboardScreen {...data} />;
}
