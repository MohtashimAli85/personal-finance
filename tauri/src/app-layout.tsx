import { ThemeProvider } from "next-themes";
import { Outlet } from "react-router";
import AppHeader from "@/components/header/app-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import StoreProvider from "@/context/store-context";
import AppSidebarShell from "./components/app-sidebar-shell";
import { getSidebarOpen } from "./lib/sidebar-state";

export default function AppLayout() {
	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="dark"
			enableSystem
			disableTransitionOnChange
		>
			<StoreProvider initialData={{ accounts: [], groupedCategories: [] }}>
				<TooltipProvider>
					<div className="app-shell bg-background">
						<SidebarProvider
							defaultOpen={getSidebarOpen()}
							className="h-full min-h-0"
						>
							<AppSidebarShell />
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
