import createEmotionServer from "@emotion/server/create-instance";
import Document, {
	type DocumentContext,
	type DocumentInitialProps,
	type DocumentProps,
	Head,
	Html,
	Main,
	NextScript,
} from "next/document";
import { Children } from "react";
import { createEmotionCache } from "../src/lib/emotion-cache";

const FOUC_PREVENTION_SCRIPT = `(function(){try{var c=document.cookie.match(/theme=(dark|light)/);var t=c?c[1]:null;var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.cookie="resolved-theme="+(d?"dark":"light")+"; path=/; max-age=31536000"}catch(e){}})()`;

interface MyDocumentProps extends DocumentProps {
	emotionStyleTags: React.ReactNode[];
}

export default function MyDocument({ emotionStyleTags }: MyDocumentProps) {
	return (
		<Html lang="en" suppressHydrationWarning>
			<Head>
				<meta name="emotion-insertion-point" content="" />
				{emotionStyleTags}
				{/** biome-ignore lint/security/noDangerouslySetInnerHtml: deliberate FOUC-prevention script */}
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: deliberate FOUC-prevention script
					dangerouslySetInnerHTML={{ __html: FOUC_PREVENTION_SCRIPT }}
				/>
			</Head>
			<body>
				<Main />
				<NextScript />
			</body>
		</Html>
	);
}

MyDocument.getInitialProps = async (
	ctx: DocumentContext,
): Promise<DocumentInitialProps & { emotionStyleTags: React.ReactNode[] }> => {
	const originalRenderPage = ctx.renderPage;

	const cache = createEmotionCache();
	const { extractCriticalToChunks } = createEmotionServer(cache);

	ctx.renderPage = () =>
		originalRenderPage({
			enhanceApp: (App) => {
				// biome-ignore lint/suspicious/noExplicitAny: Next.js App type doesn't expose emotionCache
				const Wrapped = App as any;
				// biome-ignore lint/suspicious/noExplicitAny: props injected at runtime
				return function EnhancedApp(props: any) {
					return <Wrapped emotionCache={cache} {...props} />;
				};
			},
		});

	const initialProps = await Document.getInitialProps(ctx);
	const emotionStyles = extractCriticalToChunks(initialProps.html);
	const emotionStyleTags = emotionStyles.styles.map((style) => (
		<style
			data-emotion={`${style.key} ${style.ids.join(" ")}`}
			key={style.key}
			// biome-ignore lint/security/noDangerouslySetInnerHtml: Emotion SSR pattern
			dangerouslySetInnerHTML={{ __html: style.css }}
		/>
	));

	return {
		...initialProps,
		emotionStyleTags,
		styles: Children.toArray(initialProps.styles),
	};
};
