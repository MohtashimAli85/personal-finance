import { AlertCircle } from "lucide-react";
import type { UnparsedEmail } from "@/app/actions/bank/sender-config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BankSource } from "./source-copy";
import { SOURCE_COPY } from "./source-copy";

function formatDate(value: string | null) {
	if (!value) return null;
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return value;
	return parsed.toLocaleDateString("en-CA");
}

export default function UnparsedCard({
	emails,
	source,
}: {
	emails: UnparsedEmail[];
	source: BankSource;
}) {
	if (emails.length === 0) return null;
	const isSms = source === "sms";
	const copy = SOURCE_COPY[source];

	return (
		<Card className="border-warning/40">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base text-warning">
					<AlertCircle className="size-4" />
					{emails.length}{" "}
					{emails.length === 1 ? copy.unreadableOne : copy.unreadableMany}{" "}
					couldn&apos;t be read
				</CardTitle>
				<p className="text-sm text-muted-foreground">
					These look like payments, but the app couldn&apos;t read them. Add
					them yourself with +.
				</p>
			</CardHeader>
			<CardContent>
				<ul className="divide-y text-sm">
					{emails.map((email) => {
						const date = formatDate(email.date);
						return (
							<li key={email.id} className="flex flex-col gap-0.5 py-2">
								<div className="flex items-baseline justify-between gap-3">
									<span className="truncate font-medium">
										{isSms
											? (email.from ?? "Unknown sender")
											: (email.subject ?? "(no subject)")}
									</span>
									{date && (
										<span className="shrink-0 text-xs text-muted-foreground">
											{date}
										</span>
									)}
								</div>
								{isSms && email.snippet && (
									<p className="truncate text-xs text-muted-foreground">
										{email.snippet}
									</p>
								)}
							</li>
						);
					})}
				</ul>
			</CardContent>
		</Card>
	);
}
