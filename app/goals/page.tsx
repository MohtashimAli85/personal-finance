import type { Metadata } from "next";
import { connection } from "next/server";
import { loadGoalsPage } from "@/lib/views/goals";
import GoalsClient from "./goals-client";

export const metadata: Metadata = {
	title: "Goals",
	description: "Savings goals backed by your budget",
};

export default async function GoalsPage() {
	await connection();
	const data = await loadGoalsPage();
	return <GoalsClient {...data} />;
}
