import { useLoaderData } from "react-router";
import BankTransactionsClient from "@/app/bank-transactions/bank-transactions-client";
import {
	type BankTransactionsPageData,
	loadBankTransactionsPage,
} from "@/lib/views/bank-transactions";

export async function loader() {
	return loadBankTransactionsPage();
}

export default function BankTransactionsPage() {
	const data = useLoaderData() as BankTransactionsPageData;
	return (
		<BankTransactionsClient
			{...data}
			mailSyncAvailable={true}
			aiRefineAvailable={false}
			autoSync={true}
		/>
	);
}
