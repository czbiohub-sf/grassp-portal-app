import Head from "next/head";
import LinkButton from "../src/components/mdx/LinkButton";
import { Figcaption, mdxComponents } from "../src/components/mdx-components";
import EcosystemContent from "../src/content/ecosystem.mdx";
import { SITE_NAME, SITE_URL } from "../src/seo";

const ECOSYSTEM_DESCRIPTION =
	"The grassp data portal is powered by several tools that allow uniform processing and interactive visualization of subcellular proteomics datasets.";

const components = {
	...mdxComponents,
	Figcaption,
	LinkButton,
};

export default function EcosystemPage() {
	return (
		<>
			<Head>
				<title>{`Ecosystem | ${SITE_NAME}`}</title>
				<meta name="description" content={ECOSYSTEM_DESCRIPTION} />
				<meta property="og:title" content={`Ecosystem | ${SITE_NAME}`} />
				<meta property="og:description" content={ECOSYSTEM_DESCRIPTION} />
				<meta name="twitter:title" content={`Ecosystem | ${SITE_NAME}`} />
				<meta name="twitter:description" content={ECOSYSTEM_DESCRIPTION} />
				<link rel="canonical" href={`${SITE_URL}/ecosystem`} />
			</Head>
			<main className="page-wrap py-sds-xxl">
				<EcosystemContent components={components} />
			</main>
		</>
	);
}
