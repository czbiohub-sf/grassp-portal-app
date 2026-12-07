import Head from "next/head";
import { mdxComponents } from "../src/components/mdx-components";
import AboutContent from "../src/content/about.mdx";
import { SITE_NAME, SITE_URL } from "../src/seo";

const ABOUT_DESCRIPTION = "About the grassp data portal and ecosystem";

const components = {
	...mdxComponents,
};

export default function AboutPage() {
	return (
		<>
			<Head>
				<title>{`About | ${SITE_NAME}`}</title>
				<meta name="description" content={ABOUT_DESCRIPTION} />
				<meta property="og:title" content={`About | ${SITE_NAME}`} />
				<meta property="og:description" content={ABOUT_DESCRIPTION} />
				<meta name="twitter:title" content={`About | ${SITE_NAME}`} />
				<meta name="twitter:description" content={ABOUT_DESCRIPTION} />
				<link rel="canonical" href={`${SITE_URL}/about`} />
			</Head>
			<main className="page-wrap py-sds-xxl">
				<AboutContent components={components} />
			</main>
		</>
	);
}
