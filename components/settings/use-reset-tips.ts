import { toast } from "sonner";
import { resetTours } from "@/lib/tours/seen";

export function useResetTips() {
	return () => {
		resetTours();
		toast.success("Tips will show again on each screen.");
	};
}
