import Head from "next/head";
import { fetchPortalStats, type PortalStats } from "../lib/data/portal-stats";
import ChatbotSection from "../src/components/landing/ChatbotSection";
import DynamicStatsSection from "../src/components/landing/DynamicStatsSection";
import EcosystemSection from "../src/components/landing/EcosystemSection";
import HeroSection from "../src/components/landing/HeroSection";
import { mdxComponents } from "../src/components/mdx-components";
import HomeContent from "../src/content/home.mdx";
import { SITE_URL } from "../src/seo";

interface HomeProps {
	portalStats: PortalStats;
}

export async function getServerSideProps(): Promise<{ props: HomeProps }> {
	const portalStats = await fetchPortalStats();
	return { props: { portalStats } };
}

export default function HomePage({ portalStats }: HomeProps) {
	const components = {
		...mdxComponents,
		HeroSection,
		// biome-ignore lint/correctness/noNestedComponentDefinitions: MDX components map requires injecting portalStats from SSR props.
		StatsSection: (
			props: Omit<
				React.ComponentProps<typeof DynamicStatsSection>,
				"portalStats"
			>,
		) => <DynamicStatsSection {...props} portalStats={portalStats} />,
		ChatbotSection,
		EcosystemSection,
	};
	return (
		<>
			<Head>
				<link rel="canonical" href={SITE_URL} />
			</Head>
			<main>
				<HomeContent components={components} />
			</main>
		</>
	);
}
