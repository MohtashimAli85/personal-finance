import { useState } from "react";
import {
	archiveAccount,
	deleteAccount,
} from "@/app/actions/accounts/mutations";
import { useServerAction } from "@/hooks/use-server-action";

export function useCloseAccount(accountId: string, onDone?: () => void) {
	const [transferAccountId, setTransferAccountId] = useState<string>();
	const { isPending, run } = useServerAction();

	const archive = (event: React.FormEvent) => {
		event.preventDefault();
		run(() => archiveAccount({ id: accountId, transferAccountId }), onDone);
	};

	const remove = () => run(() => deleteAccount(accountId), onDone);

	return {
		transferAccountId,
		setTransferAccountId,
		isPending,
		archive,
		remove,
	};
}
