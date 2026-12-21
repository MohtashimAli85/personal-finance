import { useLoaderData } from "react-router";
import BankTransactionsClient from "@/app/bank-transactions/bank-transactions-client";
import { hasBankExtractor } from "@/lib/bank-ai-extractor";
import {
	type BankTransactionsPageData,
	loadBankTransactionsPage,
} from "@/lib/views/bank-transactions";
import { bankSource } from "../lib/platform";

export async function loader() {
	const [data, aiReady] = await Promise.all([
		loadBankTransactionsPage(),
		hasBankExtractor(),
	]);
	return { ...data, aiReady };
}

export default function BankTransactionsPage() {
	const data = useLoaderData() as BankTransactionsPageData & {
		aiReady: boolean;
	};
	return (
		<BankTransactionsClient
			{...data}
			mailSyncAvailable={true}
			autoSync={true}
			source={bankSource()}
		/>
	);
}
