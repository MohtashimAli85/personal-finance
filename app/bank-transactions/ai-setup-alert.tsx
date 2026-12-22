import { Sparkles } from "lucide-react";
import Link from "next/link";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AiSetupAlert() {
	return (
		<Alert className="text-muted-foreground">
			<Sparkles />
			<AlertDescription>
				<p>AI can read more bank messages. It&apos;s free to set up.</p>
			</AlertDescription>
			<AlertAction>
				<Button asChild variant="outline" size="sm" className="max-md:h-11">
					<Link href="/settings/ai">Set up AI</Link>
				</Button>
			</AlertAction>
		</Alert>
	);
}
