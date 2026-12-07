import parse, {
	domToReact,
	Element,
	type HTMLReactParserOptions,
} from "html-react-parser";
import NextLinkBase from "next/link";
import { useEffect, useState } from "react";
import { type MarkdownResult, renderMarkdown } from "#/utils/markdown";

type MarkdownProps = {
	content: string;
	className?: string;
};

export function Markdown({ content, className }: MarkdownProps) {
	const [result, setResult] = useState<MarkdownResult | null>(null);

	useEffect(() => {
		renderMarkdown(content).then(setResult);
	}, [content]);

	if (!result) {
		return <div className={className} />;
	}

	const options: HTMLReactParserOptions = {
		replace: (domNode) => {
			if (domNode instanceof Element) {
				if (domNode.name === "a") {
					const href = domNode.attribs.href;
					if (href?.startsWith("/")) {
						return (
							<NextLinkBase href={href}>
								{/* biome-ignore lint/suspicious/noExplicitAny: html-react-parser types don't match cleanly */}
								{domToReact(domNode.children as any, options)}
							</NextLinkBase>
						);
					}
				}

				if (domNode.name === "img") {
					return (
						<img
							{...domNode.attribs}
							alt={domNode.attribs.alt ?? ""}
							loading="lazy"
							className="rounded-lg shadow-md"
						/>
					);
				}
			}
		},
	};

	return <div className={className}>{parse(result.markup, options)}</div>;
}
