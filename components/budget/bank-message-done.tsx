"use client";

import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import BankMessageLayout from "./bank-message-layout";
import BankMessageResult from "./bank-message-result";
import type { QuickAdd } from "./use-bank-message-sheet";

export default function BankMessageDone({
	quickAdd,
	onDone,
	onAddAnother,
}: {
	quickAdd: QuickAdd;
	onDone: () => void;
	onAddAnother: () => void;
}) {
	return (
		<BankMessageLayout
			title={quickAdd.added.length > 0 ? "Saved" : "Not saved"}
			footer={
				<>
					<Button type="button" className="h-12 w-full" onClick={onDone}>
						Done
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-12 w-full"
						onClick={onAddAnother}
					>
						Add another message
					</Button>
				</>
			}
		>
			<BankMessageResult quickAdd={quickAdd} />
			<FeedbackText feedback={quickAdd.error} />
		</BankMessageLayout>
	);
}
