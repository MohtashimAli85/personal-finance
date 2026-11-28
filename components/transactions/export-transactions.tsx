"use client";

import { Download } from "lucide-react";
import { useExportTransactions } from "@/components/transactions/use-export-transactions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export default function ExportTransactions({
	accountId,
}: {
	accountId?: string;
}) {
	const { isPending, handleExport } = useExportTransactions(accountId);

	return (
		<Button variant="outline" onClick={handleExport} disabled={isPending}>
			{isPending ? <Spinner /> : <Download />}
			<span className="max-sm:sr-only">Export</span>
		</Button>
	);
}
