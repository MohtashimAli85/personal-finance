"use client";
import { createContext, use, useMemo, useState } from "react";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

interface TransactionSelectionContextType {
	selectedIds: Set<string>;
	toggleSelection: (id: string) => void;
	selectAll: () => void;
	clearSelection: () => void;
	isSelected: (id: string) => boolean;
	allSelected: boolean;
	selectionMode: boolean;
	enterSelectionMode: (id?: string) => void;
	exitSelectionMode: () => void;
}

const TransactionSelectionContext =
	createContext<TransactionSelectionContextType>(
		{} as TransactionSelectionContextType,
	);

export const useTransactionSelection = () => use(TransactionSelectionContext);

export const TransactionSelectionProvider = ({
	children,
	transactions,
}: {
	children: React.ReactNode;
	transactions: { id: string }[];
}) => {
	const transactionIds = useMemo(
		() => transactions.map((tx) => tx.id),
		[transactions],
	);
	const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
	const [selectionMode, setSelectionMode] = useState(false);
	const selectedIds = new Set(
		transactionIds.filter((id) => checkedIds.has(id)),
	);

	const toggleSelection = (id: string) => {
		setCheckedIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	};

	const selectAll = () => setCheckedIds(new Set(transactionIds));
	const clearSelection = () => {
		setCheckedIds(new Set());
		setSelectionMode(false);
	};
	const exitSelectionMode = () => {
		setCheckedIds(new Set());
		setSelectionMode(false);
	};
	const enterSelectionMode = (id?: string) => {
		setSelectionMode(true);
		if (id) {
			setCheckedIds((prev) => {
				const next = new Set(prev);
				next.add(id);
				return next;
			});
		}
	};
	const isSelected = (id: string) => checkedIds.has(id);
	const allSelected =
		transactionIds.length > 0 && selectedIds.size === transactionIds.length;

	useBackClose(selectionMode, exitSelectionMode);

	return (
		<TransactionSelectionContext.Provider
			value={{
				selectedIds,
				toggleSelection,
				selectAll,
				clearSelection,
				isSelected,
				allSelected,
				selectionMode,
				enterSelectionMode,
				exitSelectionMode,
			}}
		>
			{children}
		</TransactionSelectionContext.Provider>
	);
};
