import type { LucideIcon } from "lucide-react";
import { type CategoryTone, categoryMark } from "@/lib/category-visual";
import IconTile from "./icon-tile";

export default function CategoryIcon({
	tone,
	name = "",
	icon,
}: {
	tone: CategoryTone;
	name?: string;
	icon?: LucideIcon;
}) {
	const mark = categoryMark(name);
	return (
		<IconTile tone={tone} icon={icon ?? mark.icon}>
			<span className="text-sm font-semibold">{mark.letter}</span>
		</IconTile>
	);
}
