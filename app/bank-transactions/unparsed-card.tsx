import { AlertCircle } from "lucide-react";
import type { UnparsedEmail } from "@/app/actions/bank/sender-config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BankSource } from "./source-copy";
import { SOURCE_COPY } from "./source-copy";

function formatDate(value: string | null) {
	if (!value) return "-";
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
					These look like transaction alerts but no parser matched their format,
					so they were not imported. Ordinary messages such as login alerts are
					not listed here.
				</p>
			</CardHeader>
			<CardContent>
				<ul className="space-y-2 text-sm">
					{emails.map((email) => (
						<li
							key={email.id}
							className="flex flex-col gap-0.5 text-muted-foreground"
						>
							<div className="flex gap-2">
								<span className="whitespace-nowrap">
									{formatDate(email.date)}
								</span>
								<span className="truncate">
									{isSms ? email.from : (email.subject ?? "(no subject)")}
								</span>
							</div>
							{isSms && email.snippet && (
								<p className="truncate text-xs">{email.snippet}</p>
							)}
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}
