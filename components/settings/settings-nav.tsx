import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/tailwindcss/utils";
import type { SettingsGroupMeta } from "./settings-groups";

export default function SettingsNav({
	groups,
	active,
	hrefFor,
}: {
	groups: SettingsGroupMeta[];
	active: string;
	hrefFor: (id: string) => string;
}) {
	return (
		<nav
			aria-label="Settings sections"
			className="flex gap-1 overflow-x-auto md:sticky md:top-0 md:w-52 md:shrink-0 md:flex-col md:self-start md:overflow-visible"
		>
			{groups.map(({ id, label, icon: Icon }) => {
				const isActive = id === active;
				return (
					<Button
						key={id}
						asChild
						variant="ghost"
						className={cn(
							"shrink-0 justify-start md:w-full",
							isActive
								? "bg-muted font-medium text-foreground"
								: "text-muted-foreground",
						)}
					>
						<Link
							href={hrefFor(id)}
							aria-current={isActive ? "page" : undefined}
						>
							<Icon />
							{label}
						</Link>
					</Button>
				);
			})}
		</nav>
	);
}
