import { ThemeProvider } from "next-themes";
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

export default function AppLayout() {
	const data = useLoaderData() as Awaited<ReturnType<typeof loader>>;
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
