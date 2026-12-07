import type { ReactNode } from "react";

interface GridProps {
	columns?: number;
	children: ReactNode;
}

export default function Grid({ columns = 2, children }: GridProps) {
	return (
		<div
			className="grid gap-sds-l mb-sds-l"
			style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
		>
			{children}
		</div>
	);
}
