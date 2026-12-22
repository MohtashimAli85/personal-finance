import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

const VIEWPORT = '[data-slot="scroll-area-viewport"]';
const scrollTops = new Map<string, number>();

export function usePageScrollRestore() {
	const contentRef = useRef<HTMLDivElement>(null);
	const { key, pathname } = useLocation();
	const navigationType = useNavigationType();

	const resetScroll = useEffectEvent(() => {
		const viewport = contentRef.current?.closest<HTMLElement>(VIEWPORT);
		if (!viewport) return;
		viewport.scrollTop =
			navigationType === "POP" ? (scrollTops.get(key) ?? 0) : 0;
	});

	const pathnameRef = useRef(pathname);
	useLayoutEffect(() => {
		if (pathnameRef.current === pathname) return;
		pathnameRef.current = pathname;
		resetScroll();
	}, [pathname]);

	useLayoutEffect(() => {
		const viewport = contentRef.current?.closest<HTMLElement>(VIEWPORT);
		if (!viewport) return;
		const save = () => scrollTops.set(key, viewport.scrollTop);
		save();
		viewport.addEventListener("scroll", save, { passive: true });
		return () => viewport.removeEventListener("scroll", save);
	}, [key]);

	return contentRef;
}
