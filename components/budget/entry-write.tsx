"use client";

import type { FormEvent } from "react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import EntryLayout from "./entry-layout";
import type { EntryWords } from "./entry-words";
import { submitOnModEnter } from "./submit-on-mod-enter";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryWrite({
	quickAdd,
	words,
	autoFocus,
	onSubmit,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	autoFocus: boolean;
	onSubmit: (event: FormEvent) => void;
}) {
	return (
		<form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
			<EntryLayout
				title={words.title}
				description={words.description}
				footer={
					<Button
						type="submit"
						className="h-12 w-full"
						disabled={quickAdd.isPending || !quickAdd.text.trim()}
					>
						{quickAdd.isPending && <Spinner />}
						{words.submit}
					</Button>
				}
			>
				<Textarea
					autoFocus={autoFocus}
					value={quickAdd.text}
					onChange={(event) => quickAdd.setText(event.target.value)}
					onKeyDown={submitOnModEnter}
					placeholder={words.placeholder ?? quickAdd.placeholder}
					aria-label={words.boxLabel}
					maxLength={words.maxLength}
					enterKeyHint="enter"
					className="max-h-60 min-h-36 shrink-0 text-base"
				/>
				{words.hint && (
					<p className="text-sm text-muted-foreground">{words.hint}</p>
				)}
				<FeedbackText feedback={quickAdd.error} />
			</EntryLayout>
		</form>
	);
}
