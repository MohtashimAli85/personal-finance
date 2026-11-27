import { forwardRef } from "react";
import { Link as RouterLink } from "react-router";

type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
	href: string;
	replace?: boolean;
	scroll?: boolean;
	prefetch?: boolean;
};

const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
	{ href, replace, scroll: _scroll, prefetch: _prefetch, ...props },
	ref,
) {
	return <RouterLink ref={ref} to={href} replace={replace} {...props} />;
});

export default Link;
