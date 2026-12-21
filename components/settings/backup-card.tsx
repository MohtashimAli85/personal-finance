"use client";

import { DatabaseBackup, Download, Upload } from "lucide-react";
import { useRef } from "react";
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useImportBackup } from "./use-import-backup";

export default function BackupCard() {
	const input = useRef<HTMLInputElement>(null);
	const { file, error, isPending, choose, cancel, confirm } = useImportBackup();

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base">
					<DatabaseBackup className="size-4" />
					Export and import
				</CardTitle>
				<CardDescription>
					Save everything to one file, or restore it from a file you saved
					earlier.
				</CardDescription>
				<CardAction className="flex flex-wrap gap-2">
					<Button variant="outline" asChild>
						<a href="/api/export" download>
							<Download className="size-4" />
							Export data
						</a>
					</Button>
					<Button
						variant="outline"
						disabled={isPending}
						onClick={() => input.current?.click()}
					>
						<Upload className="size-4" />
						Import data
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				<input
					ref={input}
					type="file"
					accept=".sqlite"
					className="hidden"
					onChange={(event) => {
						const chosen = event.target.files?.[0];
						event.target.value = "";
						if (chosen) choose(chosen);
					}}
				/>
				{error && !file && <p className="text-sm text-destructive">{error}</p>}
			</CardContent>
			<AlertDialog
				open={file !== null}
				onOpenChange={(open) => !open && !isPending && cancel()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Import {file?.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							This replaces all of your current data with the data in this file.
							Your current data is backed up first.
						</AlertDialogDescription>
					</AlertDialogHeader>
					{error && <p className="text-sm text-destructive">{error}</p>}
					<AlertDialogFooter>
						<Button variant="outline" disabled={isPending} onClick={cancel}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							disabled={isPending}
							onClick={confirm}
						>
							{isPending && <Spinner />}
							Replace my data
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	);
}
