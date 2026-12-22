import { GUILLOCHE_VIEWBOX, guillocheArt } from "@/lib/guilloche";
import { cn } from "@/lib/tailwindcss/utils";

const ART = guillocheArt();

export default function BanknotePattern({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox={GUILLOCHE_VIEWBOX}
			preserveAspectRatio="xMaxYMid slice"
			fill="none"
			stroke="currentColor"
			strokeWidth="0.8"
			vectorEffect="non-scaling-stroke"
			className={cn("text-(--balance-pattern)", className)}
		>
			<g className="opacity-[0.16]">
				{ART.rosettes.map((d) => (
					<path key={d} d={d} vectorEffect="non-scaling-stroke" />
				))}
			</g>
			<g className="opacity-[0.08]">
				{ART.waves.map((d) => (
					<path key={d} d={d} vectorEffect="non-scaling-stroke" />
				))}
			</g>
		</svg>
	);
}
