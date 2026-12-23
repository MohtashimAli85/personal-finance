import { useEffect } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { syncSmsInBackground } from "@/app/bank-transactions/sms-background-sync";
import { plural } from "@/lib/helper";
import { bankSource } from "../lib/platform";

export function useBackgroundBankSync() {
	const navigate = useNavigate();

	useEffect(() => {
		if (bankSource() !== "sms") return;
		const syncWhenVisible = () => {
			if (document.visibilityState !== "visible") return;
			syncSmsInBackground()
				.then((inserted) => {
					if (!inserted) return;
					toast(plural(inserted, "new bank transaction"), {
						action: {
							label: "Review",
							onClick: () => navigate("/bank-transactions"),
						},
					});
				})
				.catch((error) => console.error("Background bank sync failed:", error));
		};
		syncWhenVisible();
		document.addEventListener("visibilitychange", syncWhenVisible);
		return () =>
			document.removeEventListener("visibilitychange", syncWhenVisible);
	}, [navigate]);
}
