"use client";

import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import QuickAddInput from "./quick-add-input";
import { useQuickAdd } from "./use-quick-add";

export default function QuickAdd() {
	const quickAdd = useQuickAdd();

	return (
		<Popover open={quickAdd.open} onOpenChange={quickAdd.setOpen}>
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
				<QuickAddInput quickAdd={quickAdd} autoFocus />
			</PopoverContent>
		</Popover>
	);
}
