"use client";

import type { ComponentProps } from "react";
import { openExternal } from "@/lib/open-external";

export function ExternalLink({ href, onClick, ...props }: ComponentProps<"a">) {
	return (
		<a
			{...props}
			href={href}
			target="_blank"
			rel="noreferrer"
			onClick={(event) => {
				onClick?.(event);
				if (href && !event.defaultPrevented && openExternal(href)) {
					event.preventDefault();
				}
			}}
		/>
	);
}
