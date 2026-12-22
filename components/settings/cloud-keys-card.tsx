import { Fragment, type ReactNode } from "react";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { ItemGroup, ItemSeparator } from "@/components/ui/item";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AiKeyStatus } from "@/lib/settings";
import AddKeyForm from "./add-key-form";
import ProviderRow from "./provider-row";
import { PROVIDERS } from "./providers";

export default function CloudKeysCard({
	status,
	notice,
}: {
	status: AiKeyStatus;
	notice: ReactNode;
}) {
	const isMobile = useIsMobile();
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">
					{isMobile ? "AI keys" : "Cloud API keys"}
				</CardTitle>
				<CardDescription>
					The coach tries these in order and moves to the next when one fails.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{notice}
				<AddKeyForm canStore={status.canStore} />
				<ItemGroup>
					{PROVIDERS.map((provider, index) => (
						<Fragment key={provider.id}>
							{index > 0 && <ItemSeparator />}
							<ProviderRow
								provider={provider}
								source={status.providers[provider.id]}
							/>
						</Fragment>
					))}
				</ItemGroup>
			</CardContent>
		</Card>
	);
}
