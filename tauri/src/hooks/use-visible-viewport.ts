import { useEffect, useState } from "react";

export function useVisibleViewport() {
	const [box, setBox] = useState(() => ({
		bottom: 0,
		height: typeof window === "undefined" ? 0 : window.innerHeight,
	}));

	useEffect(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;
		const update = () =>
			setBox({
				bottom: Math.max(
					0,
					window.innerHeight - viewport.height - viewport.offsetTop,
				),
				height: viewport.height,
			});
		update();
		viewport.addEventListener("resize", update);
		viewport.addEventListener("scroll", update);
		return () => {
			viewport.removeEventListener("resize", update);
			viewport.removeEventListener("scroll", update);
		};
	}, []);

	return box;
}
