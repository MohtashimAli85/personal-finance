"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const className =
	"flex min-h-11 items-center gap-2 text-sm text-muted-foreground";

export function MobileBackLink({
	label = "Back",
	href,
}: {
	label?: string;
	href?: string;
}) {
	const router = useRouter();
	const content = (
		<>
			<ArrowLeft className="size-4" />
			{label}
		</>
	);

	if (href) {
		return (
			<Link href={href} className={className}>
				{content}
			</Link>
		);
	}

	return (
		<button type="button" className={className} onClick={() => router.back()}>
			{content}
		</button>
	);
}
