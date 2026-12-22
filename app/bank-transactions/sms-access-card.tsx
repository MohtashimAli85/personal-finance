import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { ExternalLink } from "@/components/external-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PRIVACY_POLICY_URL } from "@/lib/privacy-policy";

export default function SmsAccessCard({ onAllow }: { onAllow: () => void }) {
	return (
		<Card className="max-w-xl w-full mx-auto" data-tour="bank-connect">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-lg">
					<MessageSquare className="size-5" />
					Import from bank SMS
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-5">
				<ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
					<li>
						The app looks through the SMS on this phone to find your bank&apos;s
						messages, each time you open the app.
					</li>
					<li>
						It imports only from the senders you choose. Other messages are not
						saved.
					</li>
					<li>
						Messages stay on this phone, unless you add your own AI key. Then
						bank messages from those senders are sent to that AI service to read
						them.
					</li>
				</ul>
				<div className="flex flex-col gap-2 sm:flex-row">
					<Button className="h-11 sm:h-9" onClick={onAllow}>
						Allow SMS access
					</Button>
					<Button asChild variant="outline" className="h-11 sm:h-9">
						<Link href="/transactions">Not now</Link>
					</Button>
				</div>
				<Button variant="link" size="sm" className="h-auto p-0" asChild>
					<ExternalLink href={PRIVACY_POLICY_URL}>Privacy policy</ExternalLink>
				</Button>
			</CardContent>
		</Card>
	);
}
