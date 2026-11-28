import type { Page } from "playwright-core";

export const GATED = [
	"mobile-shell",
	"transactions",
	"transactions-account",
	"quick-add-drawer",
	"add-account-sheet",
	"transaction-add-sheet",
	"transaction-edit-sheet",
	"transaction-category-sheet",
	"filter-sheet",
	"sort-sheet",
	"account-switcher-sheet",
	"settings-go-to",
	"budget",
	"budget-to-budget-drawer",
	"budget-category-drawer",
	"budget-group-drawer",
	"budget-month-drawer",
	"budget-menu-drawer",
	"budget-add-group-drawer",
	"budget-add-category-drawer",
] as const;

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

export type AuditSeverity = "fail" | "warn";

export interface AuditFinding {
	route: string;
	check: string;
	severity: AuditSeverity;
	element: string;
	measured: string;
}

const INTERACTIVE_SELECTOR =
	'a[href],button,input,select,textarea,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="switch"],[role="checkbox"],[tabindex]:not([tabindex="-1"])';

export async function runMobileAudit(
	page: Page,
	route: string,
	rootSelector?: string,
): Promise<AuditFinding[]> {
	return page.evaluate(
		({ route, interactiveSelector, rootSelector }) => {
			type Finding = {
				route: string;
				check: string;
				severity: "fail" | "warn";
				element: string;
				measured: string;
			};
			const findings: Finding[] = [];
			const seen = new Set<string>();
			const push = (finding: Finding) => {
				const key = `${finding.check}|${finding.element}|${finding.measured}`;
				if (seen.has(key)) return;
				seen.add(key);
				findings.push(finding);
			};

			const roots = rootSelector
				? Array.from(document.querySelectorAll(rootSelector))
				: [document.body];
			const root = roots[roots.length - 1];
			if (!root) return findings;
			const rootEl = root as HTMLElement;

			const describe = (el: Element) => {
				const tag = el.tagName.toLowerCase();
				const id = el.id ? `#${el.id}` : "";
				const text = (el.textContent || "")
					.replace(/\s+/g, " ")
					.trim()
					.slice(0, 40);
				const aria = el.getAttribute("aria-label");
				return `${tag}${id}${aria ? `[aria-label=${aria}]` : ""}${text ? ` "${text}"` : ""}`;
			};

			const isVisuallyHidden = (el: Element) => {
				const style = window.getComputedStyle(el);
				const clip = style.clip;
				const clipPath = style.clipPath;
				if (clipPath === "inset(50%)") return true;
				if (
					clip === "rect(0px, 0px, 0px, 0px)" ||
					clip === "rect(1px, 1px, 1px, 1px)"
				)
					return true;
				const r = el.getBoundingClientRect();
				if (r.width <= 1 || r.height <= 1) return true;
				return false;
			};

			const isVisible = (el: Element) => {
				const r = el.getBoundingClientRect();
				const style = window.getComputedStyle(el);
				if (
					r.width <= 0 ||
					r.height <= 0 ||
					style.visibility === "hidden" ||
					style.display === "none" ||
					Number(style.opacity || "1") <= 0
				)
					return false;
				if (isVisuallyHidden(el)) return false;
				return true;
			};

			const inViewport = (el: Element) => {
				const r = el.getBoundingClientRect();
				return (
					r.bottom > 0 &&
					r.right > 0 &&
					r.top < window.innerHeight &&
					r.left < window.innerWidth
				);
			};

			const allEls = Array.from(root.querySelectorAll("*"));
			const vw = window.innerWidth;
			const vh = window.innerHeight;

			if (!rootSelector) {
				if (
					document.documentElement.scrollWidth >
					document.documentElement.clientWidth + 1
				) {
					push({
						route,
						check: "page-horizontal-overflow",
						severity: "fail",
						element: "html",
						measured: `${document.documentElement.scrollWidth}>${document.documentElement.clientWidth}`,
					});
				}
			} else if (rootEl.scrollWidth > rootEl.clientWidth + 1) {
				const style = window.getComputedStyle(rootEl);
				const overflowX = style.overflowX;
				if (!["auto", "scroll", "hidden", "clip"].includes(overflowX)) {
					push({
						route,
						check: "page-horizontal-overflow",
						severity: "fail",
						element: describe(rootEl),
						measured: `${rootEl.scrollWidth}>${rootEl.clientWidth}`,
					});
				}
			}

			for (const el of allEls) {
				if (!isVisible(el)) continue;
				if (el.scrollWidth <= el.clientWidth + 1) continue;
				const style = window.getComputedStyle(el);
				const overflowX = style.overflowX;
				if (!["hidden", "clip", "auto", "scroll"].includes(overflowX)) continue;
				const text = (el.textContent || "").trim();
				if (!text) continue;
				const isMoney = /[$€£¥₹]|-?\d+[.,]\d{2}/.test(text);
				const isLeafText = el.children.length === 0;
				if (isMoney && isLeafText) {
					push({
						route,
						check: "clipped-money",
						severity: "fail",
						element: describe(el),
						measured: `scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}`,
					});
					continue;
				}
				if (
					isLeafText &&
					(el.tagName.toLowerCase() === "span" ||
						el.tagName.toLowerCase() === "p")
				) {
					push({
						route,
						check: "clipped-text",
						severity: "warn",
						element: describe(el),
						measured: `scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}`,
					});
				}
			}

			if (!rootSelector) {
				const fixedBottom = Array.from(
					document.querySelectorAll("body *"),
				).filter((el) => {
					if (!isVisible(el)) return false;
					const style = window.getComputedStyle(el);
					if (style.position !== "fixed") return false;
					const r = el.getBoundingClientRect();
					return (
						r.bottom >= vh - 2 &&
						r.height > 0 &&
						r.height < vh * 0.6 &&
						r.width > vw * 0.5
					);
				});
				const fixedBottomTop = fixedBottom.reduce(
					(min, el) => Math.min(min, el.getBoundingClientRect().top),
					vh,
				);
				const scrollers = Array.from(document.querySelectorAll("*")).filter(
					(el) =>
						el.scrollHeight > el.clientHeight + 4 &&
						["auto", "scroll"].includes(window.getComputedStyle(el).overflowY),
				) as HTMLElement[];
				if (document.scrollingElement) {
					scrollers.push(document.scrollingElement as HTMLElement);
				}
				const scrollContainer =
					scrollers.sort(
						(a, b) =>
							b.scrollHeight -
							b.clientHeight -
							(a.scrollHeight - a.clientHeight),
					)[0] || document.documentElement;
				const prevTop = scrollContainer.scrollTop;
				scrollContainer.scrollTop = scrollContainer.scrollHeight;
				void scrollContainer.getBoundingClientRect();
				const inFixed = (el: Element) => {
					let cur: Element | null = el.parentElement;
					while (cur && cur !== document.body) {
						const pos = window.getComputedStyle(cur).position;
						if (pos === "fixed" || pos === "sticky") return true;
						cur = cur.parentElement;
					}
					return false;
				};
				const lastContent = Array.from(
					document.querySelectorAll("main *, [data-mobile-scroll] *"),
				)
					.filter(
						(el) =>
							isVisible(el) &&
							!el.closest("nav[aria-label='Mobile navigation']"),
					)
					.filter((el) => !inFixed(el))
					.filter((el) => el.children.length === 0)
					.filter((el) => {
						const style = window.getComputedStyle(el);
						return style.position !== "fixed" && style.position !== "sticky";
					});
				let lastBottom = 0;
				let lastEl: Element | null = null;
				for (const el of lastContent) {
					const r = el.getBoundingClientRect();
					if (r.height > 0 && r.bottom > lastBottom) {
						lastBottom = r.bottom;
						lastEl = el;
					}
				}
				if (lastBottom > fixedBottomTop + 2) {
					push({
						route,
						check: "hidden-behind-fixed-bottom",
						severity: "fail",
						element: lastEl ? describe(lastEl) : "page-content",
						measured: `lastBottom ${Math.round(lastBottom)} > fixedTop ${Math.round(fixedBottomTop)}`,
					});
				}
				scrollContainer.scrollTop = prevTop;
			}

			const interactive = Array.from(
				root.querySelectorAll(interactiveSelector),
			).filter((el) => isVisible(el) && inViewport(el));
			const hitRect = (el: Element) => {
				const r = el.getBoundingClientRect();
				let top = r.top;
				let right = r.right;
				let bottom = r.bottom;
				let left = r.left;
				for (const pseudo of ["::after", "::before"] as const) {
					const s = window.getComputedStyle(el, pseudo);
					if (
						s.content === "none" ||
						s.content === "" ||
						s.content === "normal"
					)
						continue;
					if (s.position !== "absolute" && s.position !== "fixed") continue;
					const px = (v: string) => {
						const n = parseFloat(v);
						return Number.isFinite(n) ? n : 0;
					};
					const t = s.top;
					const ri = s.right;
					const b = s.bottom;
					const le = s.left;
					if (t !== "auto" && b !== "auto" && ri !== "auto" && le !== "auto") {
						top = Math.min(top, r.top + px(t));
						left = Math.min(left, r.left + px(le));
						right = Math.max(right, r.right - px(ri));
						bottom = Math.max(bottom, r.bottom - px(b));
					} else {
						if (t !== "auto") top = Math.min(top, r.top + px(t));
						if (le !== "auto") left = Math.min(left, r.left + px(le));
						if (ri !== "auto") right = Math.max(right, r.right - px(ri));
						if (b !== "auto") bottom = Math.max(bottom, r.bottom - px(b));
					}
				}
				return { width: right - left, height: bottom - top };
			};

			for (const el of interactive) {
				const r = el.getBoundingClientRect();
				const hit = hitRect(el);
				if (hit.width < 44 || hit.height < 44) {
					const tag = el.tagName.toLowerCase();
					if (!!el.closest("p") && tag === "a") continue;
					if (window.getComputedStyle(el).pointerEvents === "none") continue;
					const parentLabel = el.closest("label");
					if (parentLabel) {
						const lr = parentLabel.getBoundingClientRect();
						if (lr.height >= 44 && lr.width >= 44) continue;
					}
					push({
						route,
						check: "small-target",
						severity: "fail",
						element: describe(el),
						measured: `${Math.round(r.width)}x${Math.round(r.height)}`,
					});
				}
			}

			for (const el of interactive) {
				const r = el.getBoundingClientRect();
				const cy = r.top + r.height / 2;
				if (cy < vh * 0.25) {
					const text = (el.textContent || "").toLowerCase();
					const aria = (el.getAttribute("aria-label") || "").toLowerCase();
					if (
						text.includes("back") ||
						aria.includes("back") ||
						aria.includes("close")
					)
						continue;
					push({
						route,
						check: "thumb-zone",
						severity: "warn",
						element: describe(el),
						measured: `centerY ${Math.round(cy)} < ${Math.round(vh * 0.25)}`,
					});
				}
			}

			const textEls = Array.from(allEls).filter((el) => {
				if (!isVisible(el) || !inViewport(el)) return false;
				if (el.children.length > 0) return false;
				return (el.textContent || "").trim().length > 0;
			});
			const smallTextException = (el: Element) => {
				if (el.closest("nav[aria-label='Mobile navigation']")) {
					return "mobile tab bar labels, space-constrained";
				}
				if (el.closest("[data-mobile-action-bar]")) {
					return "mobile action bar labels, space-constrained";
				}
				return null;
			};
			for (const el of textEls) {
				const fontSize = parseFloat(
					window.getComputedStyle(el).fontSize || "16",
				);
				if (fontSize < 14 && !smallTextException(el)) {
					push({
						route,
						check: "small-text",
						severity: "warn",
						element: describe(el),
						measured: `${fontSize}px`,
					});
				}
			}
			for (const el of Array.from(
				root.querySelectorAll("input,textarea,select"),
			)) {
				if (!isVisible(el) || !inViewport(el)) continue;
				const fontSize = parseFloat(
					window.getComputedStyle(el).fontSize || "16",
				);
				if (fontSize < 16) {
					push({
						route,
						check: "small-input-text",
						severity: "fail",
						element: describe(el),
						measured: `${fontSize}px`,
					});
				}
			}

			const parseColor = (value: string) => {
				const m = value.match(/rgba?\(([^)]+)\)/);
				if (!m) return null;
				const parts = m[1].split(",").map((p) => parseFloat(p.trim()));
				if (parts.length < 3) return null;
				return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
			};
			const srgb = (c: number) => {
				const n = c / 255;
				return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
			};
			const luminance = (c: { r: number; g: number; b: number }) =>
				0.2126 * srgb(c.r) + 0.7152 * srgb(c.g) + 0.0722 * srgb(c.b);
			const contrast = (
				a: { r: number; g: number; b: number },
				b: { r: number; g: number; b: number },
			) => {
				const l1 = luminance(a);
				const l2 = luminance(b);
				const light = Math.max(l1, l2);
				const dark = Math.min(l1, l2);
				return (light + 0.05) / (dark + 0.05);
			};
			const effectiveBg = (
				el: Element,
			): { r: number; g: number; b: number } => {
				let cur: Element | null = el;
				while (cur) {
					const c = parseColor(window.getComputedStyle(cur).backgroundColor);
					if (c && c.a > 0.95) return c;
					cur = cur.parentElement;
				}
				return { r: 255, g: 255, b: 255 };
			};
			for (const el of textEls) {
				const style = window.getComputedStyle(el);
				const fg = parseColor(style.color);
				if (!fg) continue;
				const bg = effectiveBg(el);
				const ratio = contrast(fg, bg);
				const fontSize = parseFloat(style.fontSize || "16");
				const weight = parseInt(style.fontWeight || "400", 10);
				const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
				const min = large ? 3 : 4.5;
				if (ratio < min) {
					push({
						route,
						check: "contrast",
						severity: "warn",
						element: describe(el),
						measured: `${ratio.toFixed(2)}:1 < ${min}:1`,
					});
				}
			}

			const badText = ["sidebar", "ctrl", "shift+", "hover", "right-click"];
			for (const el of allEls) {
				if (!isVisible(el)) continue;
				if (el.closest("[data-slot='sidebar']")) continue;
				const tag = el.tagName.toLowerCase();
				if (tag === "kbd") {
					push({
						route,
						check: "desktop-only-text",
						severity: "fail",
						element: describe(el),
						measured: "kbd element",
					});
					continue;
				}
				if (el.children.length > 0) continue;
				const text = (el.textContent || "").trim().toLowerCase();
				if (!text) continue;
				for (const bad of badText) {
					if (text.includes(bad)) {
						push({
							route,
							check: "desktop-only-text",
							severity: "fail",
							element: describe(el),
							measured: bad,
						});
					}
				}
			}

			return findings;
		},
		{ route, interactiveSelector: INTERACTIVE_SELECTOR, rootSelector },
	);
}

export function formatAuditTable(findings: AuditFinding[]) {
	const header =
		"| route | check | severity | element | measured |\n|---|---|---|---|---|";
	const rows = findings.map(
		(f) =>
			`| ${f.route} | ${f.check} | ${f.severity} | ${f.element.replace(/\|/g, "/")} | ${f.measured.replace(/\|/g, "/")} |`,
	);
	return [header, ...rows].join("\n");
}
