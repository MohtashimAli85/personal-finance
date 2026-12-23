"use client";
import { memo, useState } from "react";
import AccountSelector from "@/components/accounts/account-combobox";
import { TableCell, TableRow } from "@/components/ui/table";
import { useTransactionSelection } from "@/context/transaction-selection-context";
import { fromCents } from "@/lib/money";
import { Input } from "../ui/input";
import { InputNumber } from "../ui/input-number";
import TransactionCategory from "./transaction-category";
import TransactionCheckbox from "./transaction-checkbox";
import { TransactionDatePicker } from "./transaction-date-picker";
import TransferCategoryCell from "./transfer-category-cell";
import { useTransactionEdit } from "./use-transaction-edit";

const TransactionRowInner = ({
	tx,
	showAccountCell,
}: {
	tx: TransactionRow;
	showAccountCell?: boolean;
}) => {
	const { isSelected } = useTransactionSelection();
	// Locally controlled so typing doesn't write to the DB on every
	// keystroke - only on blur/Enter, once the user is done editing.
	const [notes, setNotes] = useState(tx.notes ?? "");
	const update = useTransactionEdit(tx.id);

	return (
		<TableRow
			className="group data-[status=pending]:[&_button,&_input]:italic data-[status=pending]:[&_button,&_input]:text-muted-foreground"
			title={tx.status === "pending" ? "Pending review" : undefined}
			data-state={isSelected(tx.id) ? "selected" : "default"}
			data-status={tx.status === "pending" ? "pending" : undefined}
		>
			<TableCell className="w-4 pl-2">
				<TransactionCheckbox id={tx.id} />
			</TableCell>
			<TableCell>
				<TransactionDatePicker
					date={tx.date}
					onSelect={(date) => update("date", date)}
				/>
			</TableCell>
			{showAccountCell && (
				<TableCell>
					<AccountSelector
						variant={"table"}
						value={tx.account_id ?? undefined}
						label={tx.account_name ?? undefined}
						onChange={(value) => update("account_id", value)}
					/>
				</TableCell>
			)}
			<TableCell>
				<Input
					key={`notes-${tx.notes}`}
					variant={"table"}
					placeholder="Notes"
					value={notes}
					onChange={(e) => setNotes(e.target.value)}
					onBlur={() => {
						if (notes !== (tx.notes ?? "")) {
							update("notes", notes);
						}
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter") e.currentTarget.blur();
					}}
				/>
			</TableCell>
			<TableCell>
				{tx.transfer_id ? (
					<TransferCategoryCell
						tx={tx}
						onChange={(value) => update("category_id", value)}
					/>
				) : (
					<TransactionCategory
						accountId={tx.account_id}
						value={tx.category_id ?? undefined}
						label={tx.category_name ?? undefined}
						onChange={(value) => update("category_id", value)}
					/>
				)}
			</TableCell>
			<TableCell className="text-right">
				<InputNumber
					variant={"table"}
					key={`payment-${tx.payment}`}
					defaultValue={tx.payment ? fromCents(tx.payment) : undefined}
					placeholder="0"
					onBlur={(e) => {
						const value = e.target.value.replaceAll(",", "");
						const currentDecimal = tx.payment ? fromCents(tx.payment) : "";
						if (value !== String(currentDecimal)) update("payment", value);
					}}
				/>
			</TableCell>
			<TableCell className="text-right">
				<InputNumber
					key={`deposit-${tx.deposit}`}
					variant={"table"}
					defaultValue={tx.deposit ? fromCents(tx.deposit) : undefined}
					placeholder="0"
					onBlur={(e) => {
						const value = e.target.value.replaceAll(",", "");
						const currentDecimal = tx.deposit ? fromCents(tx.deposit) : "";
						if (value !== String(currentDecimal)) update("deposit", value);
					}}
				/>
			</TableCell>
		</TableRow>
	);
};

const MemoizedTransactionRow = memo(TransactionRowInner, (prev, next) => {
	return (
		prev.tx.id === next.tx.id &&
		prev.tx.date === next.tx.date &&
		prev.tx.notes === next.tx.notes &&
		prev.tx.payment === next.tx.payment &&
		prev.tx.deposit === next.tx.deposit &&
		prev.tx.account_id === next.tx.account_id &&
		prev.tx.category_id === next.tx.category_id &&
		prev.tx.account_name === next.tx.account_name &&
		prev.tx.category_name === next.tx.category_name &&
		prev.tx.status === next.tx.status &&
		prev.tx.account_type === next.tx.account_type &&
		prev.tx.counterpart_account_type === next.tx.counterpart_account_type &&
		prev.showAccountCell === next.showAccountCell
	);
});
MemoizedTransactionRow.displayName = "TransactionRow";

export default MemoizedTransactionRow;
