"use client";

import { Button } from "../ui/button";
import { DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { useRenameAccount } from "./use-rename-account";

export default function RenameAccountForm({
	account,
	onDone,
}: {
	account: Account;
	onDone: () => void;
}) {
	const { name, setName, isPending, submit } = useRenameAccount(
		account.id,
		account.name,
		onDone,
	);

	return (
		<form onSubmit={submit} className="space-y-4">
			<DialogHeader>
				<DialogTitle>Rename account</DialogTitle>
			</DialogHeader>
			<Input
				aria-label="Account name"
				value={name}
				onChange={(event) => setName(event.target.value)}
				autoFocus
			/>
			<DialogFooter>
				<Button type="submit" disabled={isPending || !name.trim()}>
					{isPending ? "Saving…" : "Save"}
				</Button>
			</DialogFooter>
		</form>
	);
}
