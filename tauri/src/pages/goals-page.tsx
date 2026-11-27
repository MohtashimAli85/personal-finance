import { useLoaderData } from "react-router";
import GoalsClient from "@/app/goals/goals-client";
import { type GoalsPageData, loadGoalsPage } from "@/lib/views/goals";

export async function loader() {
	return loadGoalsPage();
}

export default function GoalsPage() {
	const data = useLoaderData() as GoalsPageData;
	return <GoalsClient {...data} />;
}
