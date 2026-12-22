import { useLoaderData } from "react-router";
import GoalsClient from "@/app/goals/goals-client";
import { type GoalsPageData, loadGoalsPage } from "@/lib/views/goals";
import { cachedPage } from "../lib/page-cache";

export async function loader({ request }: { request: Request }) {
	return cachedPage(request.url, loadGoalsPage);
}

export default function GoalsPage() {
	const data = useLoaderData() as GoalsPageData;
	return <GoalsClient {...data} />;
}
