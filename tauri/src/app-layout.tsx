import { invoke } from "@tauri-apps/api/core";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { Outlet, useLoaderData } from "react-router";
import AppHeader from "@/components/header/app-header";
import AppSidebar from "@/components/sidebar/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import StoreProvider from "@/context/store-context";
import { getAccounts } from "@/lib/account";
import { getGroupedCategories } from "@/lib/category";
import { getSidebarOpen } from "./lib/sidebar-state";

export async function loader() {
	const [accounts, groupedCategories] = await Promise.all([
		getAccounts(),
		getGroupedCategories(),
	]);
	return { accounts, groupedCategories };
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
	useUnloadLlmOnHide();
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
						<SidebarProvider
							defaultOpen={getSidebarOpen()}
							className="h-full min-h-0"
						>
							<AppSidebar />
							<SidebarInset className="h-full min-h-0 overflow-hidden">
								<AppHeader />
								<div className="flex min-h-0 flex-1 flex-col gap-2 p-4">
									<Outlet />
								</div>
							</SidebarInset>
						</SidebarProvider>
					</div>
				</TooltipProvider>
				<Toaster position="bottom-right" />
			</StoreProvider>
		</ThemeProvider>
	);
}
