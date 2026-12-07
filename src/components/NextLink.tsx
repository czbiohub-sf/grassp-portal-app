import NextLinkBase from "next/link";
import { type AnchorHTMLAttributes, forwardRef } from "react";

/**
 * Wrapper around next/link that accepts `href` (or `to`) and a ref, so it
 * can be passed as the `logoLinkComponent` / `linkComponent` prop to SDS
 * NavigationHeader / NavigationFooter (which forward refs and arbitrary props).
 */
interface NextLinkProps
	extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
	href?: string;
	to?: string;
}

export const NextLink = forwardRef<HTMLAnchorElement, NextLinkProps>(
	function NextLink({ href, to, children, ...rest }, ref) {
		const target = href ?? to ?? "#";
		return (
			<NextLinkBase href={target} ref={ref} {...rest}>
				{children}
			</NextLinkBase>
		);
	},
);
