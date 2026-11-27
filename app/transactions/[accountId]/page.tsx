import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TransactionRegister from "@/components/transactions/transaction-register";
import { getAccountById } from "@/lib/account";
import { loadAccountTransactionsPage } from "@/lib/views/transactions";

export async function generateMetadata(props: PageIdProps): Promise<Metadata> {
	const { accountId } = await props.params;
	return { title: (await getAccountById(accountId))?.name ?? "Account" };
}

export default async function Page(props: PageIdProps) {
	const { accountId } = await props.params;
	const data = await loadAccountTransactionsPage(
		accountId,
		await props.searchParams,
	);
	if (!data) notFound();
	return <TransactionRegister {...data} />;
}
