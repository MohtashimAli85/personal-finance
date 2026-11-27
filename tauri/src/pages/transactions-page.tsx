import { useLoaderData } from "react-router";
import TransactionRegister from "@/components/transactions/transaction-register";
import {
	loadTransactionsPage,
	type TransactionRegisterData,
} from "@/lib/views/transactions";

function toSearchParams(request: Request): SearchParams {
	const url = new URL(request.url);
	const params: SearchParams = {};
	for (const [key, value] of url.searchParams.entries()) {
		params[key] = value;
	}
	return params;
}

export async function loader({ request }: { request: Request }) {
	return loadTransactionsPage(toSearchParams(request));
}

export default function TransactionsPage() {
	const data = useLoaderData() as TransactionRegisterData;
	return <TransactionRegister {...data} />;
}
