"use client";

import { Button } from "@/components/ui/button";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxItem,
	ComboboxList,
	ComboboxTrigger,
} from "@/components/ui/combobox";
import { useStore } from "@/context/store-context";
import { useBackPopup } from "@/hooks/use-back-popup";
import { PLAIN_BUTTON } from "./entry-styles";

export default function EntryAccount({
	value,
	onChange,
}: {
	value: string | null;
	onChange: (accountId: string) => void;
}) {
	const accounts = useStore((state) => state.accounts);
	const items = accounts.map(({ id, name }) => ({ value: id, label: name }));
	const selected = items.find((item) => item.value === value) ?? null;
	const popup = useBackPopup();

	return (
		<Combobox
			items={items}
			value={selected}
			open={popup.open}
			onOpenChange={popup.onOpenChange}
			onValueChange={(item) => item && onChange(item.value)}
		>
			<ComboboxTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						className={`h-12 w-full shrink-0 justify-between gap-2 px-0 font-normal [&>svg]:-rotate-90 ${PLAIN_BUTTON}`}
					/>
				}
			>
				<span>Account</span>
				<span className="ml-auto truncate text-muted-foreground">
					{selected?.label ?? "Choose an account"}
				</span>
			</ComboboxTrigger>
			<ComboboxContent>
				<ComboboxEmpty>No accounts found.</ComboboxEmpty>
				<ComboboxList>
					{(account) => (
						<ComboboxItem
							key={account.value}
							value={account}
							className="min-h-11 text-base"
						>
							{account.label}
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}
