import Logo from "@/components/logo";
import NavItem from "@/components/sidebar/nav-item";
import { navLinks } from "@/components/sidebar/nav-links";
import {
	Sidebar,
	SidebarContent,
	SidebarGroup,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuItem,
	SidebarTrigger,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/tailwindcss/utils";

export default function AppSidebarShell() {
	return (
		<Sidebar
			className={cn(
				"hover:left-0! has-data-[state=open]:left-0! group-has-[[data-sidebar-peek]:hover]/sidebar-wrapper:left-0!",
				"group-data-[collapsible=offcanvas]:z-20 group-data-[collapsible=offcanvas]:shadow-2xl",
				"group-data-[collapsible=offcanvas]:after:absolute group-data-[collapsible=offcanvas]:after:inset-y-0 group-data-[collapsible=offcanvas]:after:left-full group-data-[collapsible=offcanvas]:after:w-3",
			)}
		>
			<SidebarHeader data-titlebar-drag>
				<div className="flex h-8 items-center gap-2 pl-2 text-sm font-semibold titlebar:pl-20">
					<Logo className="size-5 titlebar:hidden" />
					Personal Finance
					<SidebarTrigger className="ml-auto" />
				</div>
			</SidebarHeader>
			<SidebarContent>
				<SidebarGroup>
					<SidebarMenu>
						{navLinks.map(({ href, label, icon: Icon, exact }) => (
							<SidebarMenuItem key={href}>
								<NavItem href={href} exact={exact}>
									<Icon />
									<span>{label}</span>
								</NavItem>
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroup>
			</SidebarContent>
		</Sidebar>
	);
}
