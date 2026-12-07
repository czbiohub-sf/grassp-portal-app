import { expect, test } from "@playwright/test";

const listTools = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
const headers = {
	"content-type": "application/json",
	accept: "application/json, text/event-stream",
};

// /mcp is the public URL; /api/mcp/mcp is what the Biohub Chatbot is configured with.
for (const path of ["/mcp", "/api/mcp/mcp"]) {
	test(`MCP tools/list works at ${path} without a token`, async ({
		request,
	}) => {
		const response = await request.post(path, { headers, data: listTools });
		expect(response.status()).toBe(200);
		const body = await response.text();
		for (const tool of [
			"get_sample_data",
			"run_aggregation",
			"query_and_post",
		]) {
			expect(body).toContain(`"name":"${tool}"`);
		}
	});
}

test("MCP rejects a wrong token instead of falling back to anonymous", async ({
	request,
}) => {
	const response = await request.post("/mcp", {
		headers: { ...headers, authorization: "Bearer wrong-token" },
		data: listTools,
	});
	expect(response.status()).toBe(401);
});
