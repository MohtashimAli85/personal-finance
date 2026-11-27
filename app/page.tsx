import type { Metadata } from "next";
import { connection } from "next/server";
import DashboardScreen from "@/components/dashboard/dashboard-screen";
import { loadDashboardPage } from "@/lib/views/dashboard";

export const metadata: Metadata = {
	title: "Dashboard",
	description: "Personal finance overview",
};

export default async function DashboardPage() {
	await connection();
	const data = await loadDashboardPage();
	return <DashboardScreen {...data} />;
}
