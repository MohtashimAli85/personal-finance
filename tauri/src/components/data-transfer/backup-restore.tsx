import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import BackupButton from "./backup-button";
import RestoreButton from "./restore-button";

export default function BackupRestore() {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Encrypted backup</CardTitle>
				<CardDescription>
					Save everything to one file, or restore one you saved earlier.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				<BackupButton />
				<RestoreButton />
			</CardContent>
		</Card>
	);
}
