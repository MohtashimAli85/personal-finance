import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { useImportData } from "./use-import-data";

export default function ImportDataPage() {
	const {
		sourcePath,
		plan,
		replace,
		setReplace,
		running,
		result,
		error,
		chooseFile,
		runImport,
	} = useImportData();
	const counts = result?.tables ?? plan?.tables ?? [];
	const skipped =
		result?.skipped_secret_keys ?? plan?.skipped_secret_keys ?? [];

	return (
		<PageContainer>
			<PageHeader
				title="Import existing database"
				description="Copy a plaintext Electron db.sqlite into the encrypted database."
			>
				<Button disabled={running} onClick={chooseFile}>
					{running ? "Working…" : "Choose db.sqlite"}
				</Button>
			</PageHeader>
			{sourcePath && (
				<Card>
					<CardHeader>
						<CardTitle>Source</CardTitle>
						<CardDescription className="break-all">
							{sourcePath}
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-4">
						{plan?.target_non_empty && !replace && (
							<p className="text-sm text-muted-foreground">
								Target is not empty. Enable replace existing data to import.
							</p>
						)}
						{counts.length > 0 && (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Table</TableHead>
										<TableHead className="text-right">Rows</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{counts.map((table) => (
										<TableRow key={table.table}>
											<TableCell>{table.table}</TableCell>
											<TableCell className="text-right">{table.rows}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						)}
						{skipped.length > 0 && (
							<div className="flex flex-col gap-2">
								<span className="text-sm font-medium">
									Skipped secret keys — re-enter these once
								</span>
								<div className="flex flex-wrap gap-2">
									{skipped.map((key) => (
										<Badge key={key} variant="secondary">
											{key}
										</Badge>
									))}
								</div>
							</div>
						)}
						<Label
							htmlFor="replace-existing-data"
							className="flex items-center gap-2 text-sm"
						>
							<Switch
								id="replace-existing-data"
								checked={replace}
								disabled={running}
								onCheckedChange={setReplace}
							/>
							Replace existing data
						</Label>
						<Button
							disabled={
								running || !sourcePath || (!!plan?.target_non_empty && !replace)
							}
							onClick={runImport}
						>
							{running ? "Importing…" : "Import"}
						</Button>
						{result && (
							<p className="text-sm text-muted-foreground">Import finished.</p>
						)}
						{error && (
							<p className="text-sm text-destructive break-words">{error}</p>
						)}
					</CardContent>
				</Card>
			)}
			{!sourcePath && error && (
				<p className="text-sm text-destructive break-words">{error}</p>
			)}
		</PageContainer>
	);
}
