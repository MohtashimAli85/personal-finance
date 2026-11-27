import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

export default function DatabaseErrorPage({ error }: { error: unknown }) {
	const message = error instanceof Error ? error.message : String(error);
	return (
		<div className="flex min-h-dvh items-center justify-center p-4">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle>Database unavailable</CardTitle>
					<CardDescription>
						The app could not start the local database.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-sm text-muted-foreground break-words">{message}</p>
				</CardContent>
			</Card>
		</div>
	);
}
