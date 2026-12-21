import { Mail } from "lucide-react";
import { ExternalLink } from "@/components/external-link";
import FeedbackText from "@/components/feedback-text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useConnectMail } from "./use-connect-mail";

const APP_PASSWORDS_URL = "https://myaccount.google.com/apppasswords";

export default function ConnectCard({
	available = true,
}: {
	available?: boolean;
}) {
	const {
		email,
		setEmail,
		appPassword,
		setAppPassword,
		feedback,
		isPending,
		submit,
	} = useConnectMail();
	const disabled = !available || isPending;

	return (
		<Card className="max-w-xl w-full mx-auto" data-tour="bank-connect">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-lg">
					<Mail className="size-5" />
					Connect your Gmail
				</CardTitle>
				<p className="text-sm text-muted-foreground">
					The app reads bank alert emails from your inbox to import transactions
					automatically. It signs in with a Gmail app password, stored encrypted
					on this device.
				</p>
			</CardHeader>
			<CardContent className="space-y-5">
				{!available && (
					<Alert>
						<AlertDescription>
							<p>Mail sync isn&apos;t available in this app yet.</p>
						</AlertDescription>
					</Alert>
				)}
				<ol className="mb-5 space-y-2 text-sm list-decimal list-inside text-muted-foreground">
					<li>Turn on 2-Step Verification for your Google account.</li>
					<li>
						Create an app password at{" "}
						<ExternalLink
							href={APP_PASSWORDS_URL}
							className="underline underline-offset-2 hover:text-foreground"
						>
							myaccount.google.com/apppasswords
						</ExternalLink>
						.
					</li>
					<li>Enter your Gmail address and the 16-letter password below.</li>
				</ol>

				<form className="space-y-4 pt-1" onSubmit={submit}>
					<Field>
						<FieldLabel>Gmail address</FieldLabel>
						<Input
							type="email"
							autoComplete="email"
							placeholder="you@gmail.com"
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							disabled={disabled}
						/>
					</Field>
					<Field>
						<FieldLabel>App password</FieldLabel>
						<Input
							type="password"
							autoComplete="off"
							placeholder="abcd efgh ijkl mnop"
							value={appPassword}
							onChange={(event) => setAppPassword(event.target.value)}
							disabled={disabled}
						/>
						<FieldDescription>
							Not your Google password. You can revoke it any time from your
							Google account.
						</FieldDescription>
					</Field>
					<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
						<Button
							type="submit"
							className="h-11 w-full sm:h-9 sm:w-auto"
							disabled={disabled || !email || !appPassword}
						>
							{isPending && <Spinner />}
							Connect
						</Button>
						<FeedbackText feedback={feedback} />
					</div>
				</form>
			</CardContent>
		</Card>
	);
}
