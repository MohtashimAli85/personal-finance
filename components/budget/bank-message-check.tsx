"use client";

import AccountCombobox from "@/components/accounts/account-combobox";
import FeedbackText from "@/components/feedback-text";
import { SHEET_SELECT } from "@/components/transactions/transaction-cells";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useStore } from "@/context/store-context";
import BankMessageFee from "./bank-message-fee";
import BankMessageLayout from "./bank-message-layout";
import BankMessagePayment from "./bank-message-payment";
import BankMessageQuote from "./bank-message-quote";
import BankMessageResult from "./bank-message-result";
import type { QuickAdd } from "./use-bank-message-sheet";

export default function BankMessageCheck({
	quickAdd,
	hasResult,
	onEdit,
}: {
	quickAdd: QuickAdd;
	hasResult: boolean;
	onEdit: (text: string) => void;
}) {
	const severalAccounts = useStore((state) => state.accounts.length > 1);
	const { review, isPending: saving } = quickAdd;
	const { drafts } = review;
	const first = drafts[0];
	const paymentIndex = drafts.findIndex((draft) => !draft.bankFee);
	const feeIndex = drafts.findIndex((draft) => draft.bankFee);

	const rowProps = (index: number) => ({
		draft: drafts[index],
		index,
		review,
		saving,
		onRemove: () => quickAdd.removeDraft(index),
	});

	const setAccount = (accountId: string) => {
		drafts.forEach((_, index) => {
			review.setAccount(index, accountId);
		});
	};

	return (
		<BankMessageLayout
			title="Check and save"
			footer={
				<>
					<FeedbackText feedback={quickAdd.error} />
					<Button
						type="button"
						className="h-12 w-full"
						disabled={saving || !review.saveState.canSave}
						onClick={quickAdd.save}
					>
						{saving && <Spinner />}
						{review.saveState.label}
					</Button>
				</>
			}
		>
			{hasResult && <BankMessageResult quickAdd={quickAdd} />}
			<BankMessageQuote
				text={first.text}
				disabled={saving}
				onEdit={() => onEdit(first.text)}
			/>
			{paymentIndex >= 0 && <BankMessagePayment {...rowProps(paymentIndex)} />}
			{severalAccounts && (
				<AccountCombobox
					aria-label="Account"
					value={first.accountId ?? undefined}
					label={first.accountName ?? undefined}
					onChange={setAccount}
					className={`${SHEET_SELECT} shrink-0`}
					showTrigger
				/>
			)}
			{feeIndex >= 0 && <BankMessageFee {...rowProps(feeIndex)} />}
		</BankMessageLayout>
	);
}
