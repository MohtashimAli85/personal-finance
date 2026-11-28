import type { Page } from "playwright-core";

export type SmallTarget = {
	tag: string;
	text: string;
	width: number;
	height: number;
};

export async function collectSmallTargets(
	page: Page,
	minSize = 40,
): Promise<SmallTarget[]> {
	return await page.evaluate((min) => {
		const selector =
			'a[href],button,input,select,textarea,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[tabindex]:not([tabindex="-1"])';
		const elements = Array.from(document.querySelectorAll(selector));
		return elements
			.flatMap((element) => {
				if (!(element instanceof HTMLElement)) return [];
				const style = window.getComputedStyle(element);
				if (style.display === "none" || style.visibility === "hidden")
					return [];
				const rect = element.getBoundingClientRect();
				if (rect.width === 0 || rect.height === 0) return [];
				if (rect.width >= min && rect.height >= min) return [];
				const text = (
					element.getAttribute("aria-label") ||
					element.textContent ||
					element.tagName
				)
					.replace(/\s+/g, " ")
					.trim()
					.slice(0, 60);
				return [
					{
						tag: element.tagName.toLowerCase(),
						text,
						width: Math.round(rect.width),
						height: Math.round(rect.height),
					},
				];
			})
			.slice(0, 50);
	}, minSize);
}
