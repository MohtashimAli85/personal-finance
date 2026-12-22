import { useLoaderData } from "react-router";
import TransactionRegister from "@/components/transactions/transaction-register";
import {
	loadTransactionsPage,
	type TransactionRegisterData,
} from "@/lib/views/transactions";
import { cachedPage } from "../lib/page-cache";
import { toSearchParams } from "../lib/search-params";

export async function loader({ request }: { request: Request }) {
	const searchParams = toSearchParams(request);
	return cachedPage(request.url, () => loadTransactionsPage(searchParams));
}

export default function TransactionsPage() {
	const data = useLoaderData() as TransactionRegisterData;
	return <TransactionRegister {...data} />;
}
