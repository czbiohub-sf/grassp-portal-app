import createCache from "@emotion/cache";

/**
 * Emotion cache configured to prepend styles (the equivalent of MUI's
 * `<StyledEngineProvider injectFirst>` behavior in the TanStack Start build).
 * SDS components rely on this ordering so their styles win over MUI's
 * CssBaseline defaults.
 */
export function createEmotionCache() {
	return createCache({ key: "css", prepend: true });
}
