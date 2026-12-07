import type { SVGProps } from "react";

export default function Logo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 64 64"
			role="img"
			aria-label="Logo"
			{...props}
		>
			<g fill="none" stroke="currentColor" strokeLinecap="round">
				<line x1="20" y1="46" x2="34" y2="16" strokeWidth="8" />
				<line x1="34" y1="16" x2="50" y2="38" strokeWidth="6" />
			</g>
			<g fill="currentColor">
				<circle cx="20" cy="46" r="7" />
				<circle cx="34" cy="16" r="7" />
				<circle cx="50" cy="38" r="7" />
			</g>
		</svg>
	);
}
