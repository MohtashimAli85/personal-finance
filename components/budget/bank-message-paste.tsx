"use client";

import type { FormEvent } from "react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import BankMessageLayout from "./bank-message-layout";
import { submitOnModEnter } from "./submit-on-mod-enter";
import type { QuickAdd } from "./use-bank-message-sheet";

export default function BankMessagePaste({
	quickAdd,
	autoFocus,
	onSubmit,
}: {
	quickAdd: QuickAdd;
	autoFocus: boolean;
	onSubmit: (event: FormEvent) => void;
}) {
	return (
		<form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
			<BankMessageLayout
				title="Add from a bank message"
				footer={
					<Button
						type="submit"
						className="h-12 w-full"
						disabled={quickAdd.isPending || !quickAdd.text.trim()}
					>
						{quickAdd.isPending && <Spinner />}
						Read message
					</Button>
				}
			>
				<Textarea
					autoFocus={autoFocus}
					value={quickAdd.text}
					onChange={(event) => quickAdd.setText(event.target.value)}
					onKeyDown={submitOnModEnter}
					placeholder="Paste your bank message here"
					aria-label="Bank message"
					maxLength={2000}
					className="min-h-28 shrink-0 text-base"
				/>
				<FeedbackText feedback={quickAdd.error} />
			</BankMessageLayout>
		</form>
	);
}
