"use client";

import { type FormEvent, useState } from "react";
import {
	bulkDeleteTransactions,
	quickAddTransaction,
} from "@/app/actions/transaction/mutations";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useServerAction } from "@/hooks/use-server-action";

export interface QuickAdded {
	id: string;
	amount: number;
	deposit: boolean;
	category: string;
	account: string;
	date: string;
}

export function useQuickAdd(options?: {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = options?.open ?? internalOpen;
	const [text, setText] = useState("");
	const [added, setAdded] = useState<QuickAdded | null>(null);
	const { feedback, isPending, clear, run } = useActionFeedback(
		(errors) => errors?.form?.message,
	);
	const undo = useServerAction();

	const changeText = (value: string) => {
		setText(value);
		clear();
	};

	const changeOpen = (value: boolean) => {
		if (options?.onOpenChange) options.onOpenChange(value);
		else setInternalOpen(value);
		if (!value) {
			clear();
			setAdded(null);
		}
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!text.trim() || isPending) return;
		setAdded(null);
		run(
			() => quickAddTransaction(text),
			(result) => {
				setText("");
				setAdded(result.payload as unknown as QuickAdded);
			},
		);
	};

	const undoAdded = () => {
		if (!added) return;
		undo.run(
			() => bulkDeleteTransactions([added.id]),
			() => setAdded(null),
		);
	};

	return {
		open,
		setOpen: changeOpen,
		text,
		setText: changeText,
		error: feedback?.tone === "error" ? feedback : null,
		isPending,
		submit,
		added,
		undoAdded,
		isUndoing: undo.isPending,
	};
}
