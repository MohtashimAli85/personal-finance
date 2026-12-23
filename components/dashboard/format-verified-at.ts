import { formatDistanceToNow } from "date-fns";

export function formatVerifiedAt(verifiedAt: string | null, netWorth: number) {
	if (verifiedAt) {
		return `Verified ${formatDistanceToNow(new Date(verifiedAt), { addSuffix: true })}`;
	}
	return netWorth < 0
		? "Below zero? Enter your real balance"
		: "Balances not checked yet";
}
