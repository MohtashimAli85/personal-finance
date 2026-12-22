"use client";
import { useMemo, useRef, useState } from "react";
import {
	Combobox,
	ComboboxCollection,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxGroup,
	ComboboxInput,
	ComboboxItem,
	ComboboxLabel,
	ComboboxList,
	type ComboboxProps,
	ComboboxSeparator,
	ComboboxTrigger,
} from "@/components/ui/combobox";
import { useStore } from "@/context/store-context";
import { withoutStartingBalances } from "@/lib/starting-balance";

const CategoryCombobox = ({
	value,
	label: labelProp,
	onChange,
	variant = "table",
	showStartingBalances = false,
	className,
	showTrigger = false,
}: ComboboxProps & {
	showStartingBalances?: boolean;
	className?: string;
	showTrigger?: boolean;
}) => {
	const comboBtn = useRef<HTMLButtonElement>(null);
	const allGroups = useStore((state) => state.groupedCategories);
	const groupedCategories = useMemo(
		() =>
			showStartingBalances
				? allGroups
				: withoutStartingBalances(allGroups ?? [], value),
		[allGroups, showStartingBalances, value],
	);
	const label =
		labelProp ??
		allGroups
			?.flatMap((group) => group.categories)
			.find((category) => category.id === value)?.name;
	const [inputValue, setInputValue] = useState(label ?? "");

	return (
		<Combobox
			id="categoryId"
			name="categoryId"
			value={{ value, label }}
			onValueChange={(item) => {
				if (!item) return;
				if (item.value !== value && item.value) {
					onChange?.(item.value);
				}
				setInputValue(item.label ?? "");
			}}
			items={groupedCategories}
		>
			<ComboboxTrigger hidden ref={comboBtn} />
			<ComboboxInput
				className={className}
				variant={variant}
				showTrigger={showTrigger}
				placeholder="Select a category"
				value={inputValue}
				onChange={(e) => setInputValue(e.target.value)}
				onBlur={() => {
					if (!inputValue) setInputValue(label ?? "");
				}}
				onFocus={() => comboBtn.current?.click()}
			/>
			<ComboboxContent>
				<ComboboxEmpty>No Categories found.</ComboboxEmpty>
				<ComboboxList>
					{(group, index) => (
						<ComboboxGroup key={group.id} items={group.categories}>
							<ComboboxLabel>{group.name}</ComboboxLabel>
							<ComboboxCollection>
								{(category) => (
									<ComboboxItem
										key={category.id}
										value={{ value: category.id, label: category.name }}
									>
										{category.name}
									</ComboboxItem>
								)}
							</ComboboxCollection>
							{index < groupedCategories.length - 1 && <ComboboxSeparator />}
						</ComboboxGroup>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
};

export default CategoryCombobox;
