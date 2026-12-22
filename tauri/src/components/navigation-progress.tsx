import { Progress } from "@/components/ui/progress";
import { useNavigationPending } from "../hooks/use-navigation-pending";

export function NavigationProgress() {
	const pending = useNavigationPending();
	if (!pending) return null;
	return (
		<Progress
			value={100}
			aria-label="Loading"
			className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-50 h-0.5 animate-pulse rounded-none [&_[data-slot=progress-indicator]]:bg-muted-foreground"
		/>
	);
}
