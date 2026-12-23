"use client";

import type { FormEvent } from "react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import EntryLayout from "./entry-layout";
import { PRIMARY_BUTTON } from "./entry-styles";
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
						className={PRIMARY_BUTTON}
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
					className="max-h-60 min-h-[5lh] shrink-0 resize-none rounded-none border-0 bg-transparent p-0 text-lg focus-visible:ring-0 md:text-lg dark:bg-transparent"
				/>
				{words.hint && (
					<p className="text-sm text-muted-foreground">{words.hint}</p>
				)}
				<FeedbackText feedback={quickAdd.error} />
			</EntryLayout>
		</form>
	);
}
