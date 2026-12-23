"use client";
import { useRef, useState } from "react";
import type { ComboboxProps } from "@/components/ui/combobox";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	ComboboxTrigger,
} from "@/components/ui/combobox";
import { PortalContainerContext } from "@/context/portal-container-context";
import { useStore } from "@/context/store-context";

const AccountCombobox = ({
	value,
	label,
	onChange,
	variant = "default",
	modal = false,
	openOnFocus = false,
	extraItems = [],
	placeholder = "Select an account",
	className,
	showTrigger = false,
	"aria-label": ariaLabel,
}: ComboboxProps & {
	extraItems?: { value: string; label: string }[];
	placeholder?: string;
	className?: string;
	showTrigger?: boolean;
	"aria-label"?: string;
}) => {
	const accounts = useStore((state) => state.accounts);
	const comboBtn = useRef<HTMLButtonElement>(null);
	const [popupContainer, setPopupContainer] = useState<HTMLElement | null>(
		null,
	);
	const selectedLabel =
		label || accounts?.find((account) => account.id === value)?.name || "";
	const [inputValue, setInputValue] = useState(selectedLabel);
	const [syncedValue, setSyncedValue] = useState(value);
	if (value !== syncedValue) {
		setSyncedValue(value);
		setInputValue(selectedLabel);
	}
	const items = [
		...(accounts?.map((account) => ({
			value: account.id,
			label: account.name,
		})) ?? []),
		...extraItems,
	];

	return (
		<>
			<PortalContainerContext value={popupContainer}>
				<Combobox
					modal={modal}
					required
					id="account_id"
					name="account_id"
					value={{ value, label: selectedLabel }}
					onValueChange={(item) => {
						if (!item) return;
						if (item.value !== value && item.value) {
							onChange?.(item.value);
						}
						setInputValue(item.label || "");
					}}
					items={items}
				>
					<ComboboxTrigger hidden ref={comboBtn} />
					<ComboboxInput
						aria-label={ariaLabel}
						className={className}
						showTrigger={showTrigger}
						variant={variant}
						placeholder={placeholder}
						value={inputValue}
						onChange={(e) => setInputValue(e.target.value)}
						onBlur={() => {
							if (!inputValue) setInputValue(selectedLabel);
						}}
						onFocus={() => {
							if (openOnFocus) {
								comboBtn.current?.click();
							}
						}}
					/>
					<ComboboxContent>
						<ComboboxEmpty>No Accounts found.</ComboboxEmpty>
						<ComboboxList>
							{(account) => (
								<ComboboxItem key={account.value} value={account}>
									{account.label}
								</ComboboxItem>
							)}
						</ComboboxList>
					</ComboboxContent>
				</Combobox>
			</PortalContainerContext>
			<div ref={setPopupContainer} className="contents" />
		</>
	);
};

export default AccountCombobox;
