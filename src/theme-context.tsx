import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useState,
} from "react";

export type ThemePreference = "system" | "light" | "dark";

interface ThemeModeContextValue {
	isDarkMode: boolean;
	themePreference: ThemePreference;
	cycleTheme: () => void;
}

const ThemeModeContext = createContext<ThemeModeContextValue>({
	isDarkMode: false,
	themePreference: "system",
	cycleTheme: () => {},
});

export function useThemeMode() {
	return useContext(ThemeModeContext);
}

function getCookieValue(name: string): string | undefined {
	return document.cookie
		.split("; ")
		.find((c) => c.startsWith(`${name}=`))
		?.split("=")[1];
}

function setThemeCookie(value: string) {
	// biome-ignore lint: setting theme cookie for SSR
	document.cookie = `theme=${value}; path=/; max-age=31536000`;
}

function deleteThemeCookie() {
	// biome-ignore lint: deleting theme cookie
	document.cookie = "theme=; path=/; max-age=0";
}

function resolveIsDark(pref: ThemePreference): boolean {
	if (pref === "dark") return true;
	if (pref === "light") return false;
	return typeof window !== "undefined"
		? window.matchMedia("(prefers-color-scheme: dark)").matches
		: false;
}

const CYCLE_ORDER: ThemePreference[] = ["system", "light", "dark"];

function setResolvedThemeCookie(dark: boolean) {
	// biome-ignore lint: syncing resolved-theme cookie for SSR
	document.cookie = `resolved-theme=${dark ? "dark" : "light"}; path=/; max-age=31536000`;
}

interface ThemeModeProviderProps {
	children: React.ReactNode;
	serverPreference: "dark" | "light" | null;
	serverResolvedTheme: "dark" | "light" | null;
}

export function ThemeModeProvider({
	children,
	serverPreference,
	serverResolvedTheme,
}: ThemeModeProviderProps) {
	const [themePreference, setThemePreference] = useState<ThemePreference>(
		() => serverPreference ?? "system",
	);
	const [isDarkMode, setIsDarkMode] = useState(() =>
		serverResolvedTheme != null
			? serverResolvedTheme === "dark"
			: resolveIsDark(serverPreference ?? "system"),
	);

	const applyTheme = useCallback((pref: ThemePreference) => {
		const dark = resolveIsDark(pref);
		setThemePreference(pref);
		setIsDarkMode(dark);
		document.documentElement.classList.toggle("dark", dark);
		setResolvedThemeCookie(dark);
		if (pref === "system") {
			deleteThemeCookie();
		} else {
			setThemeCookie(pref);
		}
	}, []);

	const cycleTheme = useCallback(() => {
		const nextIndex =
			(CYCLE_ORDER.indexOf(themePreference) + 1) % CYCLE_ORDER.length;
		applyTheme(CYCLE_ORDER[nextIndex]);
	}, [themePreference, applyTheme]);

	// Re-apply after hydration (recovery rendering may strip dark class)
	useLayoutEffect(() => {
		const cookieTheme = getCookieValue("theme");
		const pref: ThemePreference =
			cookieTheme === "dark" || cookieTheme === "light"
				? cookieTheme
				: "system";
		applyTheme(pref);
	}, [applyTheme]);

	// Listen for system preference changes when in "system" mode
	useEffect(() => {
		const mq = window.matchMedia("(prefers-color-scheme: dark)");
		const handler = () => {
			if (themePreference === "system") {
				const dark = mq.matches;
				setIsDarkMode(dark);
				document.documentElement.classList.toggle("dark", dark);
				setResolvedThemeCookie(dark);
			}
		};
		mq.addEventListener("change", handler);
		return () => mq.removeEventListener("change", handler);
	}, [themePreference]);

	const value = useMemo(
		() => ({ isDarkMode, themePreference, cycleTheme }),
		[isDarkMode, themePreference, cycleTheme],
	);

	return (
		<ThemeModeContext.Provider value={value}>
			{children}
		</ThemeModeContext.Provider>
	);
}
