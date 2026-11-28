import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { exportTransactions } from "@/app/actions/transaction/mutations";
import { toDateKey } from "@/lib/date";

export function useExportTransactions(accountId?: string) {
	const searchParams = useSearchParams();
	const [isPending, startTransition] = useTransition();

	const handleExport = () =>
		startTransition(async () => {
			try {
				const csv = await exportTransactions({
					...Object.fromEntries(searchParams),
					accountId,
				});
				if (!csv) {
					toast.info("There are no transactions to export.");
					return;
				}
				const path = await save({
					defaultPath: `transactions-${toDateKey(new Date())}.csv`,
					filters: [{ name: "CSV", extensions: ["csv"] }],
				});
				if (!path) return;
				await writeTextFile(path, csv);
				toast.success("Transactions exported.");
			} catch (error) {
				toast.error(error instanceof Error ? error.message : String(error));
			}
		});

	return { isPending, handleExport };
}
