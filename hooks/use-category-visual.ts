import { useStore } from "@/context/store-context";
import { categoryVisual } from "@/lib/category-visual";

export function useCategoryVisual(categoryId?: string | null) {
	const groups = useStore((s) => s.groupedCategories);
	return categoryVisual(groups, categoryId);
}
