import type { Metadata } from "next";
import TransactionRegister from "@/components/transactions/transaction-register";
import { loadTransactionsPage } from "@/lib/views/transactions";

export const metadata: Metadata = {
	title: "Transactions",
	description: "View and manage all transactions",
};

export default async function Page(props: SearchPageProps) {
	const data = await loadTransactionsPage(await props.searchParams);
	return <TransactionRegister {...data} />;
}
