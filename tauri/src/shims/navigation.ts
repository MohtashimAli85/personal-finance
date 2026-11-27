import { useMemo } from "react";
import {
	useLocation,
	useNavigate,
	useSearchParams as useRouterSearchParams,
} from "react-router";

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
			refresh: () => navigate(0),
		}),
		[navigate],
	);
}

export function useSearchParams() {
	const [searchParams] = useRouterSearchParams();
	return searchParams;
}
