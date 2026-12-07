import { useEffect } from "react";

export function NotFound({
	message = "Page not found",
}: { message?: string } & Record<string, unknown> = {}) {
	useEffect(() => {
		import("@plausible-analytics/tracker").then(({ track }) => {
			track("404", { props: { path: window.location.pathname } });
		});
	}, []);

	return (
		<div className="flex items-center justify-center h-[calc(100vh-48px)]">
			<p className="prose-sds-header-l-600-wide">{message}</p>
		</div>
	);
}
