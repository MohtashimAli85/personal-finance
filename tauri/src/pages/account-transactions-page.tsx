import { useLoaderData } from "react-router";
import TransactionRegister from "@/components/transactions/transaction-register";
import {
	loadAccountTransactionsPage,
	type TransactionRegisterData,
} from "@/lib/views/transactions";
import NotFoundPage from "./not-found-page";

function toSearchParams(request: Request): SearchParams {
	const url = new URL(request.url);
	const params: SearchParams = {};
	for (const [key, value] of url.searchParams.entries()) {
		params[key] = value;
	}
	return params;
}

export async function loader({
	request,
	params,
}: {
	request: Request;
	params: { accountId?: string };
}) {
	const accountId = params.accountId;
	if (!accountId) return null;
	return loadAccountTransactionsPage(accountId, toSearchParams(request));
}

export default function AccountTransactionsPage() {
	const data = useLoaderData() as TransactionRegisterData | null;
	if (!data) return <NotFoundPage />;
	return <TransactionRegister {...data} />;
}
