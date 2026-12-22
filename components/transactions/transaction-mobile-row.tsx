"use client";

import { Check, Trash2 } from "lucide-react";
import { useRef } from "react";
import SignedAmount from "@/components/signed-amount";
import { useTransactionSelection } from "@/context/transaction-selection-context";
import { useSwipeRow } from "@/hooks/use-swipe-row";
import { cn } from "@/lib/tailwindcss/utils";
import TransactionCategoryIcon from "./transaction-category-icon";
import { useIsOffBudget } from "./use-is-off-budget";

const LONG_PRESS_MS = 450;
const TRANSFER_NOTE = "Transfer";

export default function TransactionMobileRow({
	tx,
	showAccount,
	selectionMode,
	selectable = true,
	onOpen,
	onDelete,
	onToggleCleared,
}: {
	tx: TransactionRow;
	showAccount: boolean;
	selectionMode: boolean;
	selectable?: boolean;
	onOpen: (id: string) => void;
	onDelete: (id: string) => void;
	onToggleCleared: (tx: TransactionRow) => void;
}) {
	const offBudget = useIsOffBudget(tx.account_id);
	const pending = tx.status === "pending";
	const { isSelected, toggleSelection, enterSelectionMode } =
		useTransactionSelection();
	const selected = isSelected(tx.id);
	const longPressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
		undefined,
	);
	const longPressed = useRef(false);
	const { offset, swipeHandlers } = useSwipeRow({
		enabled: !selectionMode,
		onSwipeLeft: () => onDelete(tx.id),
		onSwipeRight: () => onToggleCleared(tx),
	});

	const clearLongPress = () => {
		if (longPressTimer.current) clearTimeout(longPressTimer.current);
		longPressTimer.current = undefined;
	};

	const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
		swipeHandlers.onPointerDown(event);
		longPressed.current = false;
		clearLongPress();
		if (selectionMode || !selectable) return;
		longPressTimer.current = setTimeout(() => {
			longPressed.current = true;
			enterSelectionMode(tx.id);
		}, LONG_PRESS_MS);
	};

	const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
		swipeHandlers.onPointerMove(event);
		clearLongPress();
	};

	const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
		clearLongPress();
		swipeHandlers.onPointerUp(event);
	};

	const onClick = () => {
		if (longPressed.current) {
			longPressed.current = false;
			return;
		}
		if (selectionMode) {
			toggleSelection(tx.id);
			return;
		}
		onOpen(tx.id);
	};

	const transfer = tx.transfer_id !== null;
	const category = transfer
		? "Transfer"
		: (tx.category_name ?? (offBudget ? "Off budget" : "Uncategorized"));
	const note = transfer && tx.notes === TRANSFER_NOTE ? null : tx.notes;
	const transferTitle = tx.payment
		? `To ${tx.counterpart_account_name}`
		: `From ${tx.counterpart_account_name}`;
	const title =
		note || (transfer ? transferTitle : tx.category_name) || "Transaction";

	return (
		<div
			className="relative overflow-hidden border-b"
			data-transaction-id={tx.id}
			data-tour="transaction-row"
		>
			<div className="absolute inset-0 flex items-stretch">
				<div
					className={cn(
						"flex w-24 items-center justify-start pl-4 text-positive",
						offset > 0 ? "bg-positive/10" : "opacity-0",
					)}
				>
					<Check className="size-5" />
					<span className="sr-only">Toggle cleared</span>
				</div>
				<div className="flex-1" />
				<div
					className={cn(
						"flex w-24 items-center justify-end pr-4 text-destructive",
						offset < 0 ? "bg-destructive/10" : "opacity-0",
					)}
				>
					<Trash2 className="size-5" />
					<span className="sr-only">Delete</span>
				</div>
			</div>
			<button
				type="button"
				aria-label={`Open transaction ${title}`}
				className={cn(
					"relative flex min-h-14 w-full items-center gap-3 bg-background px-0 py-2 text-left outline-none transition-transform duration-150 ease-out focus-visible:bg-muted/50",
					selected && "bg-muted/50",
					selectionMode && "cursor-pointer",
				)}
				style={{
					transform: offset ? `translateX(${offset}px)` : undefined,
					touchAction: "pan-y",
				}}
				onClick={onClick}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerCancel={() => {
					clearLongPress();
					swipeHandlers.onPointerCancel();
				}}
			>
				{selectionMode && (
					<span
						aria-hidden="true"
						className={cn(
							"flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input shadow-xs",
							selected && "border-primary bg-primary text-primary-foreground",
						)}
					>
						{selected && <Check className="size-3" />}
					</span>
				)}
				<TransactionCategoryIcon
					transfer={transfer}
					categoryId={tx.category_id}
					categoryName={tx.category_name}
				/>
				<span className="flex min-w-0 flex-1 flex-col gap-1">
					<span
						className={cn(
							"truncate font-medium",
							pending && "italic text-muted-foreground",
							!tx.notes && "text-muted-foreground",
						)}
					>
						{title}
					</span>
					<span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
						<span className="truncate">{category}</span>
						{showAccount && tx.account_name && (
							<span className="truncate">{tx.account_name}</span>
						)}
						{pending && <span className="shrink-0">Pending</span>}
					</span>
				</span>
				<SignedAmount
					payment={tx.payment}
					deposit={tx.deposit}
					className="shrink-0"
				/>
			</button>
		</div>
	);
}
