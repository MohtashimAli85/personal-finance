import { useMemo } from "react";
import {
	useLocation,
	useNavigate,
	useSearchParams as useRouterSearchParams,
} from "react-router";
import { revalidate } from "../lib/revalidate";

type NavigateOptions = { scroll?: boolean };

export function usePathname() {
	return useLocation().pathname;
}

export function useRouter() {
	const navigate = useNavigate();

	return useMemo(
		() => ({
			push: (href: string, _options?: NavigateOptions) => navigate(href),
			replace: (href: string, options?: NavigateOptions) =>
				navigate(href, {
					replace: true,
					preventScrollReset: options?.scroll === false,
				}),
			back: () => navigate(-1),
			forward: () => navigate(1),
			refresh: () => {
				void revalidate();
			},
		}),
		[navigate],
	);
}

export function useSearchParams() {
	const [searchParams] = useRouterSearchParams();
	return searchParams;
}

export function redirect(url: string): never {
	throw new Error(`redirect(${url}) is not available in the Tauri app`);
}

export function notFound(): never {
	throw new Error("notFound() is not available in the Tauri app");
}
