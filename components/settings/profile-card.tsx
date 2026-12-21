import { UserRound } from "lucide-react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { PROFILE_LIMITS, type Profile } from "@/lib/profile-schema";
import { useProfileForm } from "./use-profile-form";

export default function ProfileCard({ profile }: { profile: Profile }) {
	const { values, dirty, feedback, isPending, update, submit } =
		useProfileForm(profile);

	return (
		<form onSubmit={submit}>
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-base">
						<UserRound className="size-4" />
						About you
					</CardTitle>
					<CardDescription>
						Tell the AI coach about yourself so its advice fits your life. This
						stays in your local database and is sent to the AI provider with
						each chat.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<Field>
						<FieldLabel>What should the coach call you?</FieldLabel>
						<Input
							value={values.name}
							onChange={update("name")}
							maxLength={PROFILE_LIMITS.name}
							placeholder="Your name or nickname"
						/>
					</Field>
					<Field>
						<FieldLabel>About you</FieldLabel>
						<Textarea
							value={values.about}
							onChange={update("about")}
							maxLength={PROFILE_LIMITS.about}
							rows={6}
							placeholder="Your work and payday, who you support, your goals, and the habits you want help with"
						/>
						<div className="flex items-start justify-between gap-3">
							<FieldDescription>
								Work and payday, who you support, big plans, habits you want
								help with.
							</FieldDescription>
							<span className="shrink-0 text-xs tabular-nums text-muted-foreground">
								{values.about.length}/{PROFILE_LIMITS.about}
							</span>
						</div>
					</Field>
					<Field>
						<FieldLabel>How should the coach talk to you?</FieldLabel>
						<Textarea
							value={values.style}
							onChange={update("style")}
							maxLength={PROFILE_LIMITS.style}
							rows={2}
							placeholder="e.g. Be blunt, keep it short, use Roman Urdu sometimes."
						/>
					</Field>
				</CardContent>
				<CardFooter className="justify-between gap-3">
					<FeedbackText feedback={feedback} />
					<Button type="submit" disabled={isPending || !dirty}>
						{isPending && <Spinner />}
						Save
					</Button>
				</CardFooter>
			</Card>
		</form>
	);
}
