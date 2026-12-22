import type { CategoryTone } from "@/lib/category-visual";

export const TONE_CLASS: Record<
	CategoryTone,
	{ tile: string; text: string; dot: string; bar: string }
> = {
	blue: {
		tile: "bg-note-blue/15 text-note-blue",
		text: "text-note-blue",
		dot: "bg-note-blue",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-blue",
	},
	purple: {
		tile: "bg-note-purple/15 text-note-purple",
		text: "text-note-purple",
		dot: "bg-note-purple",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-purple",
	},
	green: {
		tile: "bg-note-green/15 text-note-green",
		text: "text-note-green",
		dot: "bg-note-green",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-green",
	},
	orange: {
		tile: "bg-note-orange/15 text-note-orange",
		text: "text-note-orange",
		dot: "bg-note-orange",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-orange",
	},
	mustard: {
		tile: "bg-note-mustard/15 text-note-mustard",
		text: "text-note-mustard",
		dot: "bg-note-mustard",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-mustard",
	},
	teal: {
		tile: "bg-note-teal/15 text-note-teal",
		text: "text-note-teal",
		dot: "bg-note-teal",
		bar: "[&>[data-slot=progress-indicator]]:bg-note-teal",
	},
	neutral: {
		tile: "bg-muted text-muted-foreground",
		text: "text-muted-foreground",
		dot: "bg-muted-foreground/50",
		bar: "[&>[data-slot=progress-indicator]]:bg-muted-foreground/40",
	},
};
