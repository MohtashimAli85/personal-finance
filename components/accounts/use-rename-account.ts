import { useState } from "react";
import { renameAccount } from "@/app/actions/accounts/mutations";
import { useServerAction } from "@/hooks/use-server-action";

export function useRenameAccount(
	accountId: string,
	currentName: string,
	onDone: () => void,
) {
	const [name, setName] = useState(currentName);
	const { isPending, run } = useServerAction();

	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		run(() => renameAccount({ id: accountId, name }), onDone);
	};

	return { name, setName, isPending, submit };
}
