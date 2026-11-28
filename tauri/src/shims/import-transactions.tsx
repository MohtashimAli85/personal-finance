import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { Upload } from "lucide-react";
import { useCallback, useState } from "react";
import ImportFooter from "@/components/transactions/import-footer";
import ImportOptions from "@/components/transactions/import-options";
import ImportPreviewTable from "@/components/transactions/import-preview-table";
import { useImportTransactions } from "@/components/transactions/use-import-transactions";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { detectDelimiter } from "@/lib/csv";

export default function ImportTransactions({
	accountId,
}: {
	accountId?: string;
}) {
	const {
		accounts,
		open: dialogOpen,
		isPending,
		selectedAccountId,
		setSelectedAccountId,
		csv,
		rows,
		preview,
		handleOpenChange,
		handleImport,
	} = useImportTransactions(accountId);
	const [fileName, setFileName] = useState<string | null>(null);
	const [fileError, setFileError] = useState<string | null>(null);

	const pickCsv = useCallback(async () => {
		setFileError(null);
		try {
			const selected = await open({
				multiple: false,
				directory: false,
				filters: [{ name: "CSV", extensions: ["csv", "txt"] }],
			});
			if (typeof selected !== "string") return;
			const text = await readTextFile(selected);
			const firstLine = text.split("\n")[0] || "";
			csv.loadCsvText(text, detectDelimiter(firstLine));
			setFileName(selected.split(/[\\/]/).pop() ?? selected);
		} catch (cause) {
			setFileError(cause instanceof Error ? cause.message : String(cause));
		}
	}, [csv]);

	return (
		<Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
			<DialogTrigger asChild>
				<Button variant="outline">
					<Upload />
					<span className="max-sm:sr-only">Import</span>
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Import transactions (CSV)</DialogTitle>
					<DialogDescription>
						Pick a CSV file and map columns to transaction fields.
					</DialogDescription>
				</DialogHeader>

				<div className="flex items-end gap-4">
					<div className="flex-1 space-y-1.5">
						<Label>CSV file</Label>
						<div className="flex items-center gap-2">
							<Button variant="outline" onClick={pickCsv}>
								Choose CSV file
							</Button>
							<span className="text-sm text-muted-foreground break-all">
								{fileName ?? "No file chosen"}
							</span>
						</div>
					</div>
					<div className="w-48 space-y-1.5">
						<Label>Account</Label>
						<Select
							value={selectedAccountId}
							onValueChange={setSelectedAccountId}
						>
							<SelectTrigger className="w-full">
								<SelectValue placeholder="Select account" />
							</SelectTrigger>
							<SelectContent>
								{accounts?.map((a) => (
									<SelectItem key={a.id} value={a.id}>
										{a.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>
				{fileError && (
					<p className="text-sm text-destructive break-words">{fileError}</p>
				)}

				{csv.rawRows.length > 0 && (
					<>
						<ImportPreviewTable
							columns={csv.columns}
							rows={rows.previewRows}
							columnMap={csv.columnMap}
							onColumnChange={csv.updateColumnMap}
						/>
						<ImportOptions
							dateFormat={rows.dateFormat}
							onDateFormatChange={rows.setDateFormat}
							delimiter={csv.delimiter}
							onDelimiterChange={csv.handleDelimiterChange}
							hasHeader={rows.hasHeader}
							onHasHeaderChange={rows.setHasHeader}
							flipAmount={rows.flipAmount}
							onFlipAmountChange={rows.setFlipAmount}
						/>
					</>
				)}

				<DialogFooter>
					{rows.dataRows.length > 0 && selectedAccountId && (
						<ImportFooter
							isPending={isPending}
							skippedInvalidDate={rows.skippedInvalidDate}
							preview={preview}
							onImport={handleImport}
						/>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
