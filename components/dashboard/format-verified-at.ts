import { formatDistanceToNow } from "date-fns";

export function formatVerifiedAt(verifiedAt: string | null) {
	return verifiedAt
		? `Verified ${formatDistanceToNow(new Date(verifiedAt), { addSuffix: true })}`
		: "Balances not checked yet";
}
