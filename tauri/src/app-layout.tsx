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
import { getGroupedCategories } from "@/lib/category";
import { applyMoneyLocale } from "@/lib/region";
import { getRegionSettings } from "@/lib/settings";
import { MobileShell } from "./components/mobile-shell";
import TauriOnboarding from "./components/tauri-onboarding";
import { TourProvider } from "./components/tour-provider";
import { useMobileBackHandler } from "./hooks/use-mobile-back-handler";
import { useScrollFocusedInputIntoView } from "./hooks/use-scroll-focused-input-into-view";
import { getSidebarOpen } from "./lib/sidebar-state";

export async function loader() {
	const [accounts, groupedCategories, region] = await Promise.all([
		getAccounts(),
		getGroupedCategories(),
		getRegionSettings(),
	]);
	applyMoneyLocale(region.currency);
	return { accounts, groupedCategories, region };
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

export default function AppLayout() {
	const data = useLoaderData() as Awaited<ReturnType<typeof loader>>;
	const isMobile = useIsMobile();
	useUnloadLlmOnHide();
	useMobileBackHandler();
	useScrollFocusedInputIntoView();
	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="dark"
			enableSystem
			disableTransitionOnChange
		>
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
								<MobileShell />
							</SidebarProvider>
						</TourProvider>
					</div>
					<TauriOnboarding />
				</TooltipProvider>
				<Toaster
					position={isMobile ? "bottom-center" : "bottom-right"}
					offset={
						isMobile ? "calc(4.5rem + env(safe-area-inset-bottom))" : undefined
					}
				/>
			</StoreProvider>
		</ThemeProvider>
	);
}
