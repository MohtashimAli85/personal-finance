import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SmsAccessCard({ onAllow }: { onAllow: () => void }) {
	return (
		<Card className="max-w-xl w-full mx-auto" data-tour="bank-connect">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-lg">
					<MessageSquare className="size-5" />
					Read bank SMS
				</CardTitle>
				<p className="text-sm text-muted-foreground">
					We read SMS only from the bank senders you add, on this phone. Nothing
					is uploaded.
				</p>
			</CardHeader>
			<CardContent>
				<Button className="h-11 w-full sm:h-9 sm:w-auto" onClick={onAllow}>
					Allow SMS access
				</Button>
			</CardContent>
		</Card>
	);
}
