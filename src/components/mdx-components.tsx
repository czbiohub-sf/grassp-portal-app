import { Link as SdsLink } from "@czi-sds/components";
import NextLinkBase from "next/link";
import type {
	AnchorHTMLAttributes,
	HTMLAttributes,
	ImgHTMLAttributes,
} from "react";

export function MdxA(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
	const { href, children, ...rest } = props;
	if (href && (/^https?:\/\//.test(href) || /^\/(docs|api)\//.test(href))) {
		return (
			<SdsLink
				href={href}
				sdsStyle="default"
				target="_blank"
				rel="noopener noreferrer"
				style={{ fontSize: "inherit" }}
				{...rest}
			>
				{children}
			</SdsLink>
		);
	}
	// Email links get the same visible link styling, without opening a new tab.
	if (href?.startsWith("mailto:")) {
		return (
			<SdsLink
				href={href}
				sdsStyle="default"
				style={{ fontSize: "inherit" }}
				{...rest}
			>
				{children}
			</SdsLink>
		);
	}
	return (
		<NextLinkBase href={href ?? "#"} {...rest}>
			{children}
		</NextLinkBase>
	);
}

function MdxH1(props: HTMLAttributes<HTMLHeadingElement>) {
	return <h1 className="prose-sds-title-m-700-wide mb-sds-l" {...props} />;
}

function MdxH2(props: HTMLAttributes<HTMLHeadingElement>) {
	return (
		<h2 className="prose-sds-title-s-700-wide mb-sds-m mt-sds-xl" {...props} />
	);
}

function MdxP(props: HTMLAttributes<HTMLParagraphElement>) {
	return <p className="prose-sds-body-m-400-wide mb-sds-m" {...props} />;
}

function MdxImg(props: ImgHTMLAttributes<HTMLImageElement>) {
	// biome-ignore lint/a11y/useAltText: alt is provided via ...props from markdown
	return <img loading="lazy" {...props} />;
}

export function Figcaption(props: HTMLAttributes<HTMLElement>) {
	return (
		<figcaption
			className="prose-sds-body-s-400-wide text-gray-500 dark:text-gray-400 mt-sds-s"
			{...props}
		/>
	);
}

export const mdxComponents = {
	a: MdxA,
	h1: MdxH1,
	h2: MdxH2,
	p: MdxP,
	img: MdxImg,
};
