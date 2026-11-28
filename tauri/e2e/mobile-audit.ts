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
): Promise<AuditFinding[]> {
	return page.evaluate(
		({ route, interactiveSelector }) => {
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

			const isVisible = (el: Element) => {
				const r = el.getBoundingClientRect();
				const style = window.getComputedStyle(el);
				return (
					r.width > 0 &&
					r.height > 0 &&
					style.visibility !== "hidden" &&
					style.display !== "none" &&
					Number(style.opacity || "1") > 0
				);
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

			const vw = window.innerWidth;
			const vh = window.innerHeight;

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

			for (const el of Array.from(document.querySelectorAll("body *"))) {
				if (!isVisible(el)) continue;
				if (el.scrollWidth > el.clientWidth + 1) {
					const style = window.getComputedStyle(el);
					const overflowX = style.overflowX;
					if (["hidden", "clip", "auto", "scroll"].includes(overflowX)) {
						const text = (el.textContent || "").trim();
						if (!text) continue;
						const isMoney = /[$€£¥₹]|-?\d+[.,]\d{2}/.test(text);
						const isTextLike =
							el.children.length === 0 ||
							el.tagName.toLowerCase() === "span" ||
							el.tagName.toLowerCase() === "p";
						if (isTextLike || isMoney) {
							push({
								route,
								check: isMoney ? "clipped-money" : "clipped-text",
								severity: isMoney ? "fail" : "warn",
								element: describe(el),
								measured: `scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}`,
							});
						}
					}
				}
			}

			const fixedBottom = Array.from(
				document.querySelectorAll("body *"),
			).filter((el) => {
				if (!isVisible(el)) return false;
				const style = window.getComputedStyle(el);
				if (style.position !== "fixed") return false;
				const r = el.getBoundingClientRect();
				return r.bottom >= vh - 2 && r.height > 0 && r.width > vw * 0.5;
			});
			const fixedBottomTop = fixedBottom.reduce(
				(min, el) => Math.min(min, el.getBoundingClientRect().top),
				vh,
			);
			const scrollContainer =
				(document.querySelector("[data-mobile-scroll]") as HTMLElement | null) ||
				(document.scrollingElement as HTMLElement | null) ||
				document.documentElement;
			scrollContainer.scrollTo({ top: scrollContainer.scrollHeight });
			const lastContent = Array.from(
				document.querySelectorAll("main *, [data-mobile-scroll] *"),
			)
				.filter(
					(el) =>
						isVisible(el) &&
						!el.closest("nav[aria-label='Mobile navigation']"),
				)
				.filter((el) => {
					const style = window.getComputedStyle(el);
					return style.position !== "fixed" && style.position !== "sticky";
				});
			let lastBottom = 0;
			for (const el of lastContent) {
				const r = el.getBoundingClientRect();
				if (r.height > 0) lastBottom = Math.max(lastBottom, r.bottom);
			}
			if (lastBottom > fixedBottomTop + 2) {
				push({
					route,
					check: "hidden-behind-fixed-bottom",
					severity: "fail",
					element: "page-content",
					measured: `lastBottom ${Math.round(lastBottom)} > fixedTop ${Math.round(fixedBottomTop)}`,
				});
			}
			scrollContainer.scrollTo({ top: 0 });

			const interactive = Array.from(
				document.querySelectorAll(interactiveSelector),
			).filter((el) => isVisible(el) && inViewport(el));
			for (const el of interactive) {
				const r = el.getBoundingClientRect();
				if (r.width < 44 || r.height < 44) {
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

			const textEls = Array.from(document.querySelectorAll("body *")).filter(
				(el) => {
					if (!isVisible(el) || !inViewport(el)) return false;
					if (el.children.length > 0) return false;
					return (el.textContent || "").trim().length > 0;
				},
			);
			for (const el of textEls) {
				const fontSize = parseFloat(
					window.getComputedStyle(el).fontSize || "16",
				);
				if (fontSize < 14) {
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
				document.querySelectorAll("input,textarea,select"),
			)) {
				if (!isVisible(el) || !inViewport(el)) continue;
				const fontSize = parseFloat(
					window.getComputedStyle(el).fontSize || "16",
				);
				if (fontSize < 16) {
					push({
						route,
						check: "small-input-text",
						severity: "warn",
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
			for (const el of Array.from(document.querySelectorAll("body *"))) {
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
		{ route, interactiveSelector: INTERACTIVE_SELECTOR },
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
