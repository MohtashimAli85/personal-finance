import { useLoaderData } from "react-router";
import TransactionRegister from "@/components/transactions/transaction-register";
import {
	loadAccountTransactionsPage,
	type TransactionRegisterData,
} from "@/lib/views/transactions";
import { cachedPage } from "../lib/page-cache";
import { toSearchParams } from "../lib/search-params";
import NotFoundPage from "./not-found-page";

export async function loader({
	request,
	params,
}: {
	request: Request;
	params: { accountId?: string };
}) {
	const accountId = params.accountId;
	if (!accountId) return null;
	const searchParams = toSearchParams(request);
	return cachedPage(request.url, () =>
		loadAccountTransactionsPage(accountId, searchParams),
	);
}

export default function AccountTransactionsPage() {
	const data = useLoaderData() as TransactionRegisterData | null;
	if (!data) return <NotFoundPage />;
	return <TransactionRegister {...data} />;
}
