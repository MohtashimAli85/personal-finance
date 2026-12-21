import { DashboardSkeleton } from "./dashboard-skeleton";
import { MobileTabBarSkeleton } from "./mobile-tab-bar-skeleton";

export function AppBootSkeleton() {
	return (
		<div className="app-shell bg-background">
			<div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 pb-24">
				<DashboardSkeleton />
			</div>
			<MobileTabBarSkeleton />
		</div>
	);
}
