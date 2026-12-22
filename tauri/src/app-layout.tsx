import { invoke } from "@tauri-apps/api/core";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { Outlet, useLoaderData } from "react-router";
import AppHeader from "@/components/header/app-header";
import AppSidebar from "@/components/sidebar/app-sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import StoreProvider from "@/context/store-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { getAccounts } from "@/lib/account";
import { countPendingBankTransactions } from "@/lib/bank-transaction";
import { getFrequentCategoryIds, getGroupedCategories } from "@/lib/category";
import { applyMoneyLocale } from "@/lib/region";
import { getRegionSettings } from "@/lib/settings";
import { MobileShell } from "./components/mobile-shell";
import { NavigationProgress } from "./components/navigation-progress";
import { SystemBarAppearance } from "./components/system-bar-appearance";
import TauriOnboarding from "./components/tauri-onboarding";
import { TourProvider } from "./components/tour-provider";
import { useBackgroundBankSync } from "./hooks/use-background-bank-sync";
import { useMobileBackHandler } from "./hooks/use-mobile-back-handler";
import { usePageScrollRestore } from "./hooks/use-page-scroll-restore";
import { useScrollFocusedInputIntoView } from "./hooks/use-scroll-focused-input-into-view";
import { getSidebarOpen } from "./lib/sidebar-state";

export async function loader() {
	const [
		accounts,
		groupedCategories,
		frequentCategoryIds,
		region,
		pendingBankCount,
	] = await Promise.all([
		getAccounts(),
		getGroupedCategories(),
		getFrequentCategoryIds(6),
		getRegionSettings(),
		countPendingBankTransactions(),
	]);
	applyMoneyLocale(region.currency);
	return {
		accounts,
		groupedCategories,
		frequentCategoryIds,
		region,
		pendingBankCount,
	};
}

function useUnloadLlmOnHide() {
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const unload = async () => {
			try {
				const status = await invoke<{
					models: { id: string; state: { status: string } }[];
				}>("llm_status");
				await Promise.all(
					status.models
						.filter((model) => model.state.status === "loaded")
						.map((model) => invoke("llm_unload", { modelId: model.id })),
				);
			} catch {
				// best-effort
			}
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "hidden") {
				timer = setTimeout(() => {
					void unload();
				}, 60_000);
				return;
			}
			if (timer) {
				clearTimeout(timer);
				timer = undefined;
			}
		};
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			document.removeEventListener("visibilitychange", onVisibilityChange);
			if (timer) clearTimeout(timer);
		};
	}, []);
}

const PHONE_TOAST_OFFSET = {
	top: "calc(0.5rem + env(safe-area-inset-top))",
};

export default function AppLayout() {
	const data = useLoaderData() as Awaited<ReturnType<typeof loader>>;
	const isMobile = useIsMobile();
	const toasterOffset = isMobile ? PHONE_TOAST_OFFSET : undefined;
	useUnloadLlmOnHide();
	useMobileBackHandler();
	useScrollFocusedInputIntoView();
	useBackgroundBankSync();
	const contentRef = usePageScrollRestore();
	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="dark"
			enableSystem
			disableTransitionOnChange
		>
			<SystemBarAppearance />
			<StoreProvider initialData={data}>
				<TooltipProvider>
					<div className="app-shell bg-background">
						<TourProvider>
							<SidebarProvider
								defaultOpen={getSidebarOpen()}
								className="h-full min-h-0"
							>
								<AppSidebar />
								<SidebarInset className="h-full min-h-0 overflow-hidden">
									<AppHeader />
									{isMobile ? (
										<ScrollArea data-mobile-scroll className="min-h-0 flex-1">
											<div
												ref={contentRef}
												className="flex flex-col gap-2 p-4"
												style={{
													paddingBottom:
														"calc(10rem + env(safe-area-inset-bottom, 0px))",
												}}
											>
												<Outlet />
											</div>
										</ScrollArea>
									) : (
										<div
											data-mobile-scroll
											className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4 pb-4 md:overflow-hidden"
										>
											<Outlet />
										</div>
									)}
								</SidebarInset>
								<MobileShell pendingBankCount={data.pendingBankCount} />
							</SidebarProvider>
						</TourProvider>
					</div>
					<NavigationProgress />
					<TauriOnboarding />
				</TooltipProvider>
				<Toaster
					position={isMobile ? "top-center" : "bottom-right"}
					offset={toasterOffset}
					mobileOffset={toasterOffset}
				/>
			</StoreProvider>
		</ThemeProvider>
	);
}
