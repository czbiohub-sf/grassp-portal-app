import { useEffect, useState } from "react";

export default function ScrollReminder() {
	const [visible, setVisible] = useState(true);

	useEffect(() => {
		const handleScroll = () => {
			setVisible(window.scrollY < 100);
		};

		window.addEventListener("scroll", handleScroll, { passive: true });
		handleScroll();

		return () => window.removeEventListener("scroll", handleScroll);
	}, []);

	return (
		<div
			className={`fixed bottom-0 left-0 w-full z-50 pointer-events-none transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0"}`}
		>
			<div className="w-full h-64 bg-gradient-to-b from-transparent via-white/70 to-white dark:via-black/70 dark:to-black" />
			<div className="absolute bottom-6 left-0 w-full flex justify-center">
				<button
					type="button"
					onClick={() => {
						document
							.getElementById("stats-section")
							?.scrollIntoView({ behavior: "smooth" });
					}}
					className="pointer-events-auto flex items-center justify-center w-12 h-12 rounded-full bg-white dark:bg-neutral-800 shadow-lg cursor-pointer animate-bob"
					aria-label="Scroll down"
				>
					<svg
						viewBox="0 0 24 24"
						width={20}
						height={20}
						className="text-sds-color-primitive-gray-600 dark:text-white"
						fill="currentColor"
						aria-hidden="true"
					>
						<title>Scroll down</title>
						<path d="M12 2a1.5 1.5 0 0 1 1.5 1.5v13.38l4.44-4.44a1.5 1.5 0 0 1 2.12 2.12l-7 7a1.5 1.5 0 0 1-2.12 0l-7-7a1.5 1.5 0 0 1 2.12-2.12l4.44 4.44V3.5A1.5 1.5 0 0 1 12 2Z" />
					</svg>
				</button>
			</div>
		</div>
	);
}
