import { Link } from "@czi-sds/components";
import { NextLink } from "../NextLink";

// Example proteins offered next to a protein search box ("Try: ..."). Shared by
// the home page hero and the protein search page so the two stay the same.
export const PROTEIN_SEARCH_EXAMPLES = [
	{ label: "SEC61B", href: "/proteins/search?q=SEC61B" },
	{ label: "TOMM20", href: "/proteins/search?q=TOMM20" },
	{ label: "LAMP1", href: "/proteins/search?q=LAMP1" },
	{ label: "ACTB", href: "/proteins/search?q=ACTB" },
];

interface ProteinSearchExamplesProps {
	examples?: { label: string; href: string }[];
	className?: string;
}

export function ProteinSearchExamples({
	examples = PROTEIN_SEARCH_EXAMPLES,
	className,
}: ProteinSearchExamplesProps) {
	if (examples.length === 0) return null;
	return (
		<p className={className}>
			Try:{" "}
			{examples.map((example, index) => (
				<span key={example.label}>
					<Link
						component={NextLink}
						href={example.href}
						sdsStyle="default"
						style={{ fontSize: "inherit" }}
					>
						{example.label}
					</Link>
					{index < examples.length - 1 && ", "}
				</span>
			))}
		</p>
	);
}
