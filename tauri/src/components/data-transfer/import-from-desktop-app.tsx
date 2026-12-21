import { FileUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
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
import { useImportData } from "../../hooks/use-import-data";

export default function ImportFromDesktopApp() {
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
		<div className="flex flex-col gap-4">
			<Card>
				<CardHeader>
					<CardTitle>Pick your old app&apos;s db.sqlite</CardTitle>
					<CardDescription>
						Choose a db.sqlite copied from the closed desktop app. On a phone,
						pick a copy made after closing the old app.
					</CardDescription>
					<CardAction>
						<Button variant="outline" disabled={running} onClick={chooseFile}>
							<FileUp className="size-4" />
							{running ? "Working…" : "Choose db.sqlite"}
						</Button>
					</CardAction>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					{sourcePath && (
						<p className="break-all text-sm text-muted-foreground">
							{sourcePath}
						</p>
					)}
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
								Skipped secrets — these are not copied. Re-enter them once:
							</span>
							<div className="flex flex-wrap gap-2">
								{skipped.map((key) => (
									<Badge key={key} variant="secondary">
										{key}
									</Badge>
								))}
							</div>
							<p className="text-sm text-muted-foreground">
								API keys and mail password must be re-entered in Settings.
							</p>
						</div>
					)}
					{sourcePath && (
						<>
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
							{replace && (
								<p className="text-sm text-destructive">
									Replace erases your current data in this app before importing.
								</p>
							)}
							<Button
								disabled={
									running ||
									!sourcePath ||
									(!!plan?.target_non_empty && !replace)
								}
								onClick={runImport}
							>
								{running ? "Importing…" : "Import"}
							</Button>
						</>
					)}
					{result && (
						<p className="text-sm text-muted-foreground">Import finished.</p>
					)}
					{error && (
						<p className="text-sm text-destructive wrap-anywhere">{error}</p>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
