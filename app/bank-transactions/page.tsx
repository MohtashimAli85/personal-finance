import type { Metadata } from "next";
import { loadBankTransactionsPage } from "@/lib/views/bank-transactions";
import BankTransactionsClient from "./bank-transactions-client";

export const metadata: Metadata = {
	title: "Bank transactions",
	description: "Import transactions from your bank email alerts",
};

export default async function BankTransactionsPage() {
	const data = await loadBankTransactionsPage();
	return <BankTransactionsClient {...data} />;
}
