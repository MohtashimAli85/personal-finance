import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import type { SettingsGroup } from "./settings-groups";
import SettingsNav from "./settings-nav";

export default function SettingsShell({
	groups,
	active,
	hrefFor,
}: {
	groups: SettingsGroup[];
	active: string;
	hrefFor: (id: string) => string;
}) {
	const current = groups.find((group) => group.id === active) ?? groups[0];
	return (
		<PageContainer className="max-w-5xl gap-6">
			<PageHeader title="Settings" />
			<div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-10">
				<SettingsNav groups={groups} active={current.id} hrefFor={hrefFor} />
				<div className="flex min-w-0 max-w-2xl flex-1 flex-col gap-8">
					<div className="flex flex-col gap-1">
						<h2 className="text-lg font-semibold">{current.label}</h2>
						<p className="text-sm text-muted-foreground">
							{current.description}
						</p>
					</div>
					{current.content}
				</div>
			</div>
		</PageContainer>
	);
}
