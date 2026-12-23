"use client";

import { ArrowUp } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/tailwindcss/utils";
import QuickAddResult from "./quick-add-result";
import QuickAddReview from "./quick-add-review";
import type { useQuickAdd } from "./use-quick-add";

type QuickAdd = ReturnType<typeof useQuickAdd>;

const BANK_MESSAGE_PLACEHOLDER = "Paste your bank message here";

export default function QuickAddInput({
	quickAdd,
	className,
	autoFocus = false,
	bankMessage = false,
}: {
	quickAdd: QuickAdd;
	className?: string;
	autoFocus?: boolean;
	bankMessage?: boolean;
}) {
	const formRef = useRef<HTMLFormElement>(null);

	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			formRef.current?.requestSubmit();
		}
	};

	const hasResult = quickAdd.added.length > 0 || quickAdd.failed.length > 0;

	return (
		<form
			ref={formRef}
			onSubmit={quickAdd.submit}
			className={cn("flex flex-col gap-2", className)}
		>
			{hasResult && !quickAdd.error && (
				<QuickAddResult
					added={quickAdd.added}
					failed={quickAdd.failed}
					onUndo={quickAdd.undoEntry}
					onUndoAll={quickAdd.undoAll}
					isUndoing={quickAdd.isUndoing}
					isUndoingAll={quickAdd.isUndoingAll}
				/>
			)}
			<Textarea
				{...({ ref: quickAdd.inputRef } as object)}
				autoFocus={autoFocus}
				disabled={quickAdd.isSaving}
				value={quickAdd.text}
				onChange={(event) => quickAdd.setText(event.target.value)}
				onKeyDown={onKeyDown}
				placeholder={
					bankMessage ? BANK_MESSAGE_PLACEHOLDER : quickAdd.placeholder
				}
				aria-label={bankMessage ? "Bank message" : "Describe the transactions"}
				maxLength={2000}
				enterKeyHint="enter"
				rows={3}
				className="min-h-[calc(3lh+1rem)] max-h-[calc(8lh+1rem)] text-base"
			/>
			<div className="flex items-center justify-between gap-2">
				<p className="text-xs text-muted-foreground">
					{bankMessage
						? "Check the amount and payee, then tap Save."
						: "One per line, like a quick note."}
				</p>
				<Button
					type="submit"
					size="icon"
					disabled={quickAdd.isPending || !quickAdd.text.trim()}
					aria-label="Send"
				>
					{quickAdd.isPending ? <Spinner /> : <ArrowUp />}
				</Button>
			</div>
			{quickAdd.review.drafts.length > 0 && (
				<QuickAddReview
					review={quickAdd.review}
					saving={quickAdd.isPending}
					onSave={quickAdd.save}
					onRemove={quickAdd.removeDraft}
				/>
			)}
			<FeedbackText feedback={quickAdd.error} />
		</form>
	);
}
