import { NavigationFooter } from "@czi-sds/components";
import { forwardRef, useEffect, useRef, useState } from "react";
import type { ThemePreference } from "../theme-context";
import { useThemeMode } from "../theme-context";
import { NextLink } from "./NextLink";

const LABELS: Record<ThemePreference, string> = {
	system: "System",
	light: "Light",
	dark: "Dark",
};

const ThemeNavLink = forwardRef<HTMLButtonElement>((_, ref) => {
	const { themePreference, cycleTheme } = useThemeMode();
	const [showLabel, setShowLabel] = useState(false);
	const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
	const prevPref = useRef(themePreference);

	useEffect(() => {
		if (prevPref.current === themePreference) return;
		prevPref.current = themePreference;
		setShowLabel(true);
		clearTimeout(timeoutRef.current);
		timeoutRef.current = setTimeout(() => setShowLabel(false), 2000);
		return () => clearTimeout(timeoutRef.current);
	});

	return (
		<button
			ref={ref}
			type="button"
			onClick={cycleTheme}
			className="bg-transparent border-none p-0 font-inherit text-[12px] leading-[18px] tracking-[0.06px] text-[#c3c3c3] hover:text-white cursor-pointer"
		>
			Theme{showLabel ? ` (${LABELS[themePreference]})` : ""}
		</button>
	);
});

export default function Footer() {
	return (
		<NavigationFooter
			backgroundAppearance="dark"
			title="grassp"
			logoComponent={NextLink}
			logoUrl="/"
			navItems={[
				{
					label: "Datasets",
					component: NextLink,
					linkProps: { href: "/datasets" },
				},
			]}
			navLinks={[
				{
					label: "Biohub Website",
					url: "https://biohub.org/",
				},
				{
					label: "Privacy Policy",
					url: "https://biohub.org/privacy-policy/",
				},
				{
					label: "Report a Bug",
					url: "mailto:grassp@biohub.org",
				},
				{
					label: "Theme",
					component: ThemeNavLink,
				},
			]}
		/>
	);
}
