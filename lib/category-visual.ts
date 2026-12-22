import {
	Baby,
	Banknote,
	Car,
	Clapperboard,
	Coins,
	Droplets,
	Dumbbell,
	Flag,
	Flame,
	Fuel,
	Gift,
	GraduationCap,
	HandHeart,
	HeartHandshake,
	House,
	Landmark,
	type LucideIcon,
	PawPrint,
	PiggyBank,
	Plane,
	Plug,
	Repeat,
	Scissors,
	ShieldAlert,
	ShoppingBag,
	ShoppingBasket,
	Smartphone,
	Sparkles,
	Stethoscope,
	Utensils,
	Wifi,
	Wrench,
	Zap,
} from "lucide-react";

export type NoteTone =
	| "blue"
	| "purple"
	| "green"
	| "orange"
	| "mustard"
	| "teal";
export type CategoryTone = NoteTone | "neutral";

const STARTER_GROUP_TONES: Record<string, NoteTone> = {
	everyday: "orange",
	bills: "blue",
	family: "purple",
	savings: "mustard",
};

const HASHED_GROUP_TONES: NoteTone[] = [
	"green",
	"blue",
	"purple",
	"orange",
	"mustard",
];

function hash(text: string) {
	let h = 2166136261;
	for (const char of text) {
		h ^= char.codePointAt(0) ?? 0;
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

const STARTING_BALANCE = /\bstarting balances?\b/i;

export function groupTone(group: {
	id: string;
	name: string;
	is_income?: boolean;
}): NoteTone {
	if (group.is_income) return "teal";
	const starter = STARTER_GROUP_TONES[group.name.trim().toLowerCase()];
	if (starter) return starter;
	return HASHED_GROUP_TONES[hash(group.id) % HASHED_GROUP_TONES.length];
}

export function categoryTone(
	group: { id: string; name: string; is_income?: boolean },
	categoryName: string,
): CategoryTone {
	return STARTING_BALANCE.test(categoryName) ? "neutral" : groupTone(group);
}

const ICON_RULES: [RegExp, LucideIcon][] = [
	[STARTING_BALANCE, Flag],
	[/\bother income\b/i, Coins],
	[/\b(salary|salaries|income|wages?)\b/i, Banknote],
	[/\b(bank|charges?|fee)\b/i, Landmark],
	[/\b(groceries|grocery|ration|sabzi|kirana)\b/i, ShoppingBasket],
	[
		/\b(fast food|eating out|restaurants?|chai|coffee|food|dining)\b/i,
		Utensils,
	],
	[/\b(petrol|fuel|diesel)\b/i, Fuel],
	[/\b(transport|careem|uber|taxi|rickshaw|bus|commute)\b/i, Car],
	[/\b(car repair|mechanic|garage)\b/i, Wrench],
	[/\b(electricity|electric|bijli|k-electric|wapda)\b/i, Zap],
	[/\bgas\b/i, Flame],
	[/\bwater\b/i, Droplets],
	[/\butilit(y|ies)\b/i, Plug],
	[/\b(internet|wifi|broadband)\b/i, Wifi],
	[/\b(mobile|phone|sim|prepaid|postpaid)\b/i, Smartphone],
	[/\b(rent|house|housing|home)\b/i, House],
	[/\b(shopping|clothes|clothing|shoes)\b/i, ShoppingBag],
	[/\b(gym|fitness)\b/i, Dumbbell],
	[/\b(entertainment|movies?|cinema)\b/i, Clapperboard],
	[/\b(maids?|cleaners?|cleaning|household help|servants?)\b/i, Sparkles],
	[/\b(haircuts?|salon|barber|personal care|grooming)\b/i, Scissors],
	[/\b(subscriptions?|netflix|spotify|youtube|icloud)\b/i, Repeat],
	[/\b(kids?|children|baby|diapers?)\b/i, Baby],
	[/\b(pets?|vet|dogs?|cats?)\b/i, PawPrint],
	[/\b(family|ammi|abbu|parents?)\b/i, HandHeart],
	[/\b(charity|zakat|sadqa|sadaqah|khairat|donations?)\b/i, HeartHandshake],
	[/\bgifts?\b/i, Gift],
	[/\bemergency\b/i, ShieldAlert],
	[/\b(eid|holidays?|travel|trips?|vacations?|umrah)\b/i, Plane],
	[/\b(health|medical|doctors?|medicines?|hospital|clinic)\b/i, Stethoscope],
	[
		/\b(education|school|schools|fees|tuition|college|university)\b/i,
		GraduationCap,
	],
	[/\b(savings?|committee|bc)\b/i, PiggyBank],
];

export function categoryMark(name: string): {
	icon: LucideIcon | undefined;
	letter: string;
} {
	const trimmed = name.trim();
	const rule = ICON_RULES.find(([pattern]) => pattern.test(trimmed));
	return {
		icon: rule?.[1],
		letter: trimmed.charAt(0).toUpperCase() || "?",
	};
}

export function categoryVisual(
	groups: GroupedCategory[],
	categoryId?: string | null,
): { name: string; tone: CategoryTone } | undefined {
	if (!categoryId) return undefined;
	for (const group of groups) {
		const category = group.categories.find((c) => c.id === categoryId);
		if (category)
			return { name: category.name, tone: categoryTone(group, category.name) };
	}
	return undefined;
}
