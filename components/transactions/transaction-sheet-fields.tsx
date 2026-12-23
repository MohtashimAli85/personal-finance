"use client";

import type { RefObject } from "react";
import AccountCombobox from "@/components/accounts/account-combobox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import TransactionAmountField from "./transaction-amount-field";
import TransactionCategoryRow from "./transaction-category-row";
import { SHEET_SELECT } from "./transaction-cells";
import TransactionDateChips from "./transaction-date-chips";
import TransactionMoreOptions from "./transaction-more-options";
import TransferCategoryField, {
	type TransferCategory,
} from "./transfer-category-field";
import type { SheetPopups } from "./use-sheet-popups";
import type { Direction } from "./use-transaction-direction";

export type AccountField = {
	value?: string;
	label?: string;
	onChange: (id: string) => void;
};

export type SheetFields = {
	direction: Direction;
	onDirectionChange: (direction: Direction) => void;
	amount: string;
	onAmountChange: (amount: string) => void;
	amountError?: string;
	amountInputRef?: RefObject<HTMLInputElement | null>;
	autoFocusAmount?: boolean;
	categoryId?: string;
	onCategoryChange: (id: string | null) => void;
	offBudget: boolean;
	date: string;
	onDateChange: (date: string) => void;
	account?: AccountField;
	transfer?: { from: AccountField; to: AccountField };
	transferCategory?: TransferCategory;
	moreAccount?: AccountField;
	notes: string;
	onNotesChange: (notes: string) => void;
	status?: { cleared: boolean; onChange: (cleared: boolean) => void };
	onDelete?: () => void;
	deleting?: boolean;
};

export default function TransactionSheetFields({
	fields,
	popups,
}: {
	fields: SheetFields;
	popups: SheetPopups;
}) {
	return (
		<div className="flex flex-col gap-5">
			<TransactionAmountField
				direction={fields.direction}
				onDirectionChange={fields.onDirectionChange}
				amount={fields.amount}
				onAmountChange={fields.onAmountChange}
				error={fields.amountError}
				inputRef={fields.amountInputRef}
				autoFocus={fields.autoFocusAmount}
				canTransfer={!!fields.transfer}
			/>
			{fields.direction !== "transfer" &&
				(fields.offBudget ? (
					<p className="text-sm italic text-muted-foreground">Off budget</p>
				) : (
					<TransactionCategoryRow
						direction={fields.direction}
						value={fields.categoryId}
						onChange={fields.onCategoryChange}
						open={popups.categoryOpen}
						onOpenChange={popups.setCategoryOpen}
					/>
				))}
			<TransactionDateChips
				date={fields.date}
				onDateChange={fields.onDateChange}
				open={popups.dateOpen}
				onOpenChange={popups.setDateOpen}
			/>
			{fields.direction === "transfer" && fields.transfer ? (
				<>
					<Field>
						<FieldLabel>From</FieldLabel>
						<AccountCombobox
							placeholder="From account"
							value={fields.transfer.from.value}
							label={fields.transfer.from.label}
							onChange={fields.transfer.from.onChange}
							className={SHEET_SELECT}
							showTrigger
						/>
					</Field>
					<Field>
						<FieldLabel>To</FieldLabel>
						<AccountCombobox
							placeholder="To account"
							value={fields.transfer.to.value}
							label={fields.transfer.to.label}
							onChange={fields.transfer.to.onChange}
							className={SHEET_SELECT}
							showTrigger
						/>
					</Field>
					{fields.transferCategory && (
						<TransferCategoryField
							category={fields.transferCategory}
							open={popups.categoryOpen}
							onOpenChange={popups.setCategoryOpen}
						/>
					)}
				</>
			) : (
				fields.account && (
					<AccountCombobox
						value={fields.account.value}
						label={fields.account.label}
						onChange={fields.account.onChange}
						className={SHEET_SELECT}
						showTrigger
					/>
				)
			)}
			<Input
				aria-label="Note"
				placeholder="Note (optional)"
				className="h-11 min-h-11"
				value={fields.notes}
				onChange={(event) => fields.onNotesChange(event.target.value)}
			/>
			{(fields.status || fields.onDelete || fields.moreAccount) && (
				<TransactionMoreOptions
					open={popups.moreOpen}
					onOpenChange={popups.setMoreOpen}
					account={fields.moreAccount}
					status={fields.status}
					onDelete={fields.onDelete}
					deleting={fields.deleting}
				/>
			)}
		</div>
	);
}
