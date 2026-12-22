import { TONE_CLASS } from "@/components/note-tone-classes";
import { type CategoryTone, categoryMark } from "@/lib/category-visual";
import { cn } from "@/lib/tailwindcss/utils";

export default function CategoryChipMark({
	name,
	tone,
	selected,
}: {
	name: string;
	tone: CategoryTone;
	selected: boolean;
}) {
	const { icon: Icon } = categoryMark(name);
	const color = selected ? undefined : TONE_CLASS[tone].text;
	if (Icon) {
		return (
			<Icon aria-hidden="true" className={cn("size-3.5 shrink-0", color)} />
		);
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				"size-2 shrink-0 rounded-full",
				selected ? "bg-current" : TONE_CLASS[tone].dot,
			)}
		/>
	);
}
