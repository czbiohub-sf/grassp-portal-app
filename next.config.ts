import path from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const withMDX = createMDX({
	extension: /\.mdx?$/,
	options: {
		remarkPlugins: [
			["remark-gfm", {}],
			["remark-frontmatter", ["yaml"]],
			["remark-mdx-frontmatter", {}],
		],
		rehypePlugins: [["rehype-slug", {}]],
	},
});

// grassp.apps.biohub.org is the one public domain. The legacy hosts below 301 to it,
// keeping path and query, so old dataset links still land on the right page. The gateway
// can only redirect a whole service, so the redirect lives here (as in zebrahub).
// /api/* and /mcp stay served on every host: MCP clients don't reliably follow redirects
// on POST, and the Biohub Chatbot calls grassp.apps.czbiohub.org/api/mcp/mcp.
const PUBLIC_ORIGIN = "https://grassp.apps.biohub.org";
const REDIRECTED_HOSTS =
	"(?:grassp\\.apps\\.czbiohub\\.org|grassp\\.sf\\.czbiohub\\.org|proteinxlocation\\.sf\\.czbiohub\\.org)";

const config: NextConfig = {
	async redirects() {
		return [
			{
				source: "/:path((?!api(?:/|$)|mcp$).*)",
				has: [{ type: "host", value: REDIRECTED_HOSTS }],
				destination: `${PUBLIC_ORIGIN}/:path`,
				statusCode: 301,
			},
		];
	},
	pageExtensions: ["ts", "tsx", "mdx"],
	reactStrictMode: true,
	transpilePackages: ["@czi-sds/components"],
	compiler: {
		emotion: true,
	},
	experimental: {
		optimizePackageImports: [
			"@mui/material",
			"@mui/icons-material",
			"lucide-react",
		],
	},
	turbopack: {
		root: path.resolve(__dirname),
	},
};

export default withMDX(config);
