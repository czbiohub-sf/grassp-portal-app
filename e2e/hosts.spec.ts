import { expect, test } from "@playwright/test";

// These tests set the Host header, which only reaches `next start` directly. A deployed
// target routes by TLS SNI first, so they run against local builds only.
const target = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
test.skip(
	!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(target),
	"needs to set the Host header on a local build",
);

const PUBLIC_ORIGIN = "https://grassp.apps.biohub.org";
const REDIRECTED_HOSTS = [
	"grassp.apps.czbiohub.org",
	"grassp.sf.czbiohub.org",
	"proteinxlocation.sf.czbiohub.org",
];

test.describe("one public domain", () => {
	for (const host of REDIRECTED_HOSTS) {
		test(`${host} 301s to grassp.apps.biohub.org, keeping path and query`, async ({
			request,
		}) => {
			const response = await request.get("/datasets/some_dataset?ref=e2e", {
				headers: { host },
				maxRedirects: 0,
			});
			expect(response.status()).toBe(301);
			expect(response.headers().location).toBe(
				`${PUBLIC_ORIGIN}/datasets/some_dataset?ref=e2e`,
			);
		});
	}

	test("MCP and API paths are served on old hosts, not redirected", async ({
		request,
	}) => {
		const mcp = await request.post("/mcp", {
			headers: {
				host: "grassp.apps.czbiohub.org",
				"content-type": "application/json",
				accept: "application/json, text/event-stream",
			},
			data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
			maxRedirects: 0,
		});
		expect(mcp.status()).toBe(200);

		const health = await request.get("/api/healthz", {
			headers: { host: "grassp.apps.czbiohub.org" },
			maxRedirects: 0,
		});
		expect(health.status()).toBe(200);
	});

	for (const host of [
		"grassp.apps.biohub.org",
		"grassp.apps-staging.czbiohub.org",
	]) {
		test(`${host} serves pages`, async ({ request }) => {
			const response = await request.get("/about", {
				headers: { host },
				maxRedirects: 0,
			});
			expect(response.status()).toBe(200);
		});
	}
});
