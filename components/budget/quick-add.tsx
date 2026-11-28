"use client";

import { ArrowUp, Bot } from "lucide-react";
import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/components/ui/input-group";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import QuickAddResult from "./quick-add-result";
import { useQuickAdd } from "./use-quick-add";

export default function QuickAdd() {
	const quickAdd = useQuickAdd();
	const { open, setOpen, text, setText, error, isPending, submit, added } =
		quickAdd;

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					size="icon-lg"
					className="fixed right-6 bottom-6 z-20 hidden size-12 rounded-full shadow-lg md:inline-flex"
					aria-label="Quick add a transaction"
				>
					<Bot className="size-5" />
				</Button>
			</PopoverTrigger>
			<PopoverContent side="top" align="end" className="w-80">
				<PopoverHeader>
					<PopoverTitle>Quick add</PopoverTitle>
					<PopoverDescription>
						An amount and a category. Add a date or account if you like.
					</PopoverDescription>
				</PopoverHeader>
				<form onSubmit={submit} className="flex flex-col gap-2">
					<InputGroup>
						<InputGroupInput
							autoFocus
							value={text}
							onChange={(event) => setText(event.target.value)}
							placeholder="3000 fast food yesterday"
							aria-label="Describe the transaction"
							maxLength={200}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								type="submit"
								size="icon-xs"
								variant="default"
								disabled={isPending || !text.trim()}
								aria-label="Add transaction"
							>
								{isPending ? <Spinner /> : <ArrowUp />}
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
					<FeedbackText feedback={error} />
					{added && !error && (
						<QuickAddResult
							added={added}
							onUndo={quickAdd.undoAdded}
							isUndoing={quickAdd.isUndoing}
						/>
					)}
				</form>
			</PopoverContent>
		</Popover>
	);
}
