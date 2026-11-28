"use client";

import { ArrowUp } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
import FeedbackText from "@/components/feedback-text";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupTextarea,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/tailwindcss/utils";
import QuickAddResult from "./quick-add-result";
import type { useQuickAdd } from "./use-quick-add";

type QuickAdd = ReturnType<typeof useQuickAdd>;

export default function QuickAddInput({
	quickAdd,
	className,
	textareaClassName,
	autoFocus = false,
}: {
	quickAdd: QuickAdd;
	className?: string;
	textareaClassName?: string;
	autoFocus?: boolean;
}) {
	const formRef = useRef<HTMLFormElement>(null);

	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key === "Enter" && !event.shiftKey) {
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
			{quickAdd.progress && (
				<p className="text-xs text-muted-foreground" aria-live="polite">
					Adding {quickAdd.progress.current} of {quickAdd.progress.total}…
				</p>
			)}
			<InputGroup className="h-auto items-end">
				<InputGroupTextarea
					{...({ ref: quickAdd.inputRef } as object)}
					autoFocus={autoFocus}
					value={quickAdd.text}
					onChange={(event) => quickAdd.setText(event.target.value)}
					onKeyDown={onKeyDown}
					placeholder="3000 fast food yesterday"
					aria-label="Describe the transaction"
					maxLength={2000}
					enterKeyHint="send"
					rows={1}
					className={cn(
						"min-h-[3.25rem] max-h-[7.5rem] resize-none py-3.5 pr-14",
						textareaClassName,
					)}
				/>
				<InputGroupAddon
					align="inline-end"
					className="absolute right-3 bottom-2.5 p-0"
				>
					<InputGroupButton
						type="submit"
						size="icon-xs"
						variant="default"
						disabled={quickAdd.isPending || !quickAdd.text.trim()}
						aria-label="Add transaction"
						className="size-11 rounded-md [&>svg]:size-4"
					>
						{quickAdd.isPending ? <Spinner /> : <ArrowUp />}
					</InputGroupButton>
				</InputGroupAddon>
			</InputGroup>
			<p className="text-xs text-muted-foreground">
				Separate entries with commas or new lines
			</p>
			<FeedbackText feedback={quickAdd.error} />
		</form>
	);
}
