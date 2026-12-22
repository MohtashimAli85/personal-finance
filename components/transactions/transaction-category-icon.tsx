"use client";

import { ArrowLeftRight } from "lucide-react";
import CategoryIcon from "@/components/category-icon";
import { useCategoryVisual } from "@/hooks/use-category-visual";

export default function TransactionCategoryIcon({
	transfer,
	categoryId,
	categoryName,
}: {
	transfer: boolean;
	categoryId: string | null;
	categoryName: string | null;
}) {
	const visual = useCategoryVisual(categoryId);
	if (transfer) return <CategoryIcon tone="neutral" icon={ArrowLeftRight} />;
	return (
		<CategoryIcon tone={visual?.tone ?? "neutral"} name={categoryName ?? ""} />
	);
}
