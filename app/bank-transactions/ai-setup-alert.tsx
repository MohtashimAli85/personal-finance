import { Sparkles } from "lucide-react";
import Link from "next/link";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AiSetupAlert() {
	return (
		<Alert className="text-muted-foreground">
			<Sparkles />
			<AlertDescription>
				<p>
					Set up AI for better results — add an API key or download the
					on-device model.
				</p>
			</AlertDescription>
			<AlertAction>
				<Button asChild variant="outline" size="sm">
					<Link href="/settings/ai">Set up AI</Link>
				</Button>
			</AlertAction>
		</Alert>
	);
}
