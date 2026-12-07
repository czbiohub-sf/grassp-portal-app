import { ProgressProvider, useProgress } from "@bprogress/react";
import { useRouter } from "next/router";
import { useEffect } from "react";

function ProgressController() {
	const router = useRouter();
	const { start, stop } = useProgress();

	useEffect(() => {
		const handleStart = () => start();
		const handleStop = () => stop();

		router.events.on("routeChangeStart", handleStart);
		router.events.on("routeChangeComplete", handleStop);
		router.events.on("routeChangeError", handleStop);

		return () => {
			router.events.off("routeChangeStart", handleStart);
			router.events.off("routeChangeComplete", handleStop);
			router.events.off("routeChangeError", handleStop);
		};
	}, [router.events, start, stop]);

	return null;
}

export default function BProgressProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<ProgressProvider
			height="4px"
			color="#ffffff"
			options={{ showSpinner: false }}
		>
			<ProgressController />
			{children}
		</ProgressProvider>
	);
}
