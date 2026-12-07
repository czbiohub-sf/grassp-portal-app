import { Theme as SDSTheme } from "@czi-sds/components";
import {
	CacheProvider,
	type EmotionCache,
	ThemeProvider as EmotionThemeProvider,
} from "@emotion/react";
import CssBaseline from "@mui/material/CssBaseline";
import { StyledEngineProvider, ThemeProvider } from "@mui/material/styles";
import {
	HydrationBoundary,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import type { AppProps } from "next/app";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import BProgressProvider from "../src/components/BProgressProvider";
import Footer from "../src/components/Footer";
import Header from "../src/components/Header";
import {
	DEFAULT_DESCRIPTION,
	OG_IMAGE_PATH,
	SITE_NAME,
	SITE_URL,
} from "../src/seo";
import "../src/styles.css";
import { createEmotionCache } from "../src/lib/emotion-cache";
import { ThemeModeProvider, useThemeMode } from "../src/theme-context";

const HIDE_FOOTER_ROUTES = ["/datasets"];

const clientCache = createEmotionCache();

interface MyAppProps extends AppProps {
	emotionCache?: EmotionCache;
}

export default function App({
	Component,
	pageProps,
	emotionCache = clientCache,
}: MyAppProps) {
	const router = useRouter();
	const hideFooter = HIDE_FOOTER_ROUTES.some((route) =>
		router.pathname.startsWith(route),
	);

	const [queryClient] = useState(() => new QueryClient());

	const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
	useEffect(() => {
		if (!plausibleDomain) return;
		let cancelled = false;
		import("@plausible-analytics/tracker").then(({ init }) => {
			if (cancelled) return;
			init({
				domain: plausibleDomain,
				endpoint: "/api/plausible",
				outboundLinks: true,
				fileDownloads: true,
			});
		});
		return () => {
			cancelled = true;
		};
	}, [plausibleDomain]);

	return (
		<CacheProvider value={emotionCache}>
			<Head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<title>{SITE_NAME}</title>
				<meta name="description" content={DEFAULT_DESCRIPTION} />
				<meta property="og:site_name" content={SITE_NAME} />
				<meta property="og:type" content="website" />
				<meta property="og:title" content={SITE_NAME} />
				<meta property="og:description" content={DEFAULT_DESCRIPTION} />
				<meta property="og:image" content={`${SITE_URL}${OG_IMAGE_PATH}`} />
				<meta name="twitter:card" content="summary_large_image" />
				<meta name="twitter:title" content={SITE_NAME} />
				<meta name="twitter:description" content={DEFAULT_DESCRIPTION} />
				<meta name="twitter:image" content={`${SITE_URL}${OG_IMAGE_PATH}`} />
			</Head>
			<ThemeModeProvider
				serverPreference={pageProps.serverPreference ?? null}
				serverResolvedTheme={pageProps.serverResolvedTheme ?? null}
			>
				<QueryClientProvider client={queryClient}>
					<HydrationBoundary state={pageProps.dehydratedState}>
						<ThemedApp>
							<Header />
							<div style={{ flex: 1 }}>
								<Component {...pageProps} />
							</div>
							{!hideFooter && <Footer />}
						</ThemedApp>
					</HydrationBoundary>
				</QueryClientProvider>
			</ThemeModeProvider>
		</CacheProvider>
	);
}

function ThemedApp({ children }: { children: React.ReactNode }) {
	const { isDarkMode } = useThemeMode();
	const theme = useMemo(
		() => SDSTheme(isDarkMode ? "dark" : "light"),
		[isDarkMode],
	);

	// SDS theme prop change toggles dark mode on <html> classes; ensures
	// SSR-rendered `dark` class survives client mounting.
	useEffect(() => {
		document.documentElement.classList.toggle("dark", isDarkMode);
	}, [isDarkMode]);

	return (
		<StyledEngineProvider injectFirst>
			<ThemeProvider theme={theme}>
				<EmotionThemeProvider theme={theme}>
					<CssBaseline />
					<BProgressProvider>
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								minHeight: "100vh",
							}}
						>
							{children}
						</div>
					</BProgressProvider>
				</EmotionThemeProvider>
			</ThemeProvider>
		</StyledEngineProvider>
	);
}
