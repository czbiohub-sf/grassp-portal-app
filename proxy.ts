import { type NextRequest, NextResponse } from "next/server";

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|favicon.svg|robots.txt|manifest.json|assets/).*)",
	],
};

// Public API paths that use API-key auth via EXTERNAL_APIS_API_KEYS
const API_KEY_PREFIXES = ["/api/v1/"];
// MCP server has its own auth (Bearer MCP_API_TOKEN via withMcpAuth in the route),
// so the proxy must skip Basic Auth + API-key check and only apply CORS.
const MCP_PREFIX = "/api/mcp";
// Short public URL for the MCP server. The Biohub Chatbot keeps using /api/mcp/mcp.
const MCP_SHORT_PATH = "/mcp";
const MCP_ENDPOINT = "/api/mcp/mcp";
const ALWAYS_OPEN = new Set([
	"/api/tunnel",
	"/api/plausible",
	"/docs/api",
	"/api/openapi.json",
	// Kubelet liveness/readiness probes don't carry Basic Auth credentials —
	// gating /healthz on auth would 401 the probes into CrashLoopBackOff.
	"/api/healthz",
]);

function isApiKeyPath(path: string): boolean {
	return API_KEY_PREFIXES.some((p) => path === p || path.startsWith(p));
}

function isMcpPath(path: string): boolean {
	return path === MCP_PREFIX || path.startsWith(`${MCP_PREFIX}/`);
}

function isAlwaysOpen(path: string): boolean {
	return ALWAYS_OPEN.has(path);
}

function unauthorized(): NextResponse {
	return new NextResponse("Authentication required", {
		status: 401,
		headers: {
			"WWW-Authenticate": 'Basic realm="grassp-portal", charset="UTF-8"',
		},
	});
}

function applyCorsHeaders(res: NextResponse) {
	res.headers.set("access-control-allow-origin", "*");
	res.headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
	res.headers.set("access-control-allow-headers", "*");
	res.headers.set("access-control-max-age", "0");
}

function parseApiKeys(raw: string): Map<string, string> {
	const map = new Map<string, string>();
	for (const key of raw
		.split(",")
		.map((k) => k.trim())
		.filter(Boolean)) {
		const match = key.match(/^grassp_([^_]+)_/);
		map.set(key, match?.[1] ?? "unknown");
	}
	return map;
}

function checkApiKey(req: NextRequest): NextResponse | null {
	if (process.env.EXTERNAL_APIS_PUBLIC === "true") return null;

	const keysRaw = process.env.EXTERNAL_APIS_API_KEYS;
	if (!keysRaw) {
		return new NextResponse(JSON.stringify({ error: "API not configured" }), {
			status: 503,
			headers: { "Content-Type": "application/json" },
		});
	}

	const auth = req.headers.get("authorization");
	const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
	const keys = parseApiKeys(keysRaw);

	if (!token || !keys.has(token)) {
		return new NextResponse(
			JSON.stringify({ error: "Invalid or missing API key" }),
			{
				status: 401,
				headers: { "Content-Type": "application/json" },
			},
		);
	}

	return null;
}

export function proxy(req: NextRequest) {
	const path = req.nextUrl.pathname;

	// Rewritten here rather than in next.config, because Next.js runs this proxy before
	// config rewrites and Basic Auth below would otherwise challenge /mcp.
	if (path === MCP_SHORT_PATH) {
		if (req.method === "OPTIONS") {
			const res = new NextResponse(null, { status: 204 });
			applyCorsHeaders(res);
			return res;
		}
		const target = req.nextUrl.clone();
		target.pathname = MCP_ENDPOINT;
		const res = NextResponse.rewrite(target);
		applyCorsHeaders(res);
		return res;
	}

	if (isMcpPath(path)) {
		// MCP route handles its own auth; just add CORS + preflight here.
		if (req.method === "OPTIONS") {
			const res = new NextResponse(null, { status: 204 });
			applyCorsHeaders(res);
			return res;
		}
		const res = NextResponse.next();
		applyCorsHeaders(res);
		return res;
	}

	if (isApiKeyPath(path)) {
		if (req.method === "OPTIONS") {
			const res = new NextResponse(null, { status: 204 });
			applyCorsHeaders(res);
			return res;
		}
		const apiKeyError = checkApiKey(req);
		if (apiKeyError) {
			applyCorsHeaders(apiKeyError);
			return apiKeyError;
		}
		const res = NextResponse.next();
		applyCorsHeaders(res);
		return res;
	}

	if (isAlwaysOpen(path)) {
		return NextResponse.next();
	}

	const user = process.env.BASIC_AUTH_USER;
	const pass = process.env.BASIC_AUTH_PASSWORD;
	if (!user || !pass) {
		return NextResponse.next();
	}

	const header = req.headers.get("authorization");
	if (!header?.startsWith("Basic ")) {
		return unauthorized();
	}

	let decoded: string;
	try {
		decoded = atob(header.slice(6));
	} catch {
		return unauthorized();
	}

	const sepIndex = decoded.indexOf(":");
	if (sepIndex < 0) return unauthorized();
	const submittedUser = decoded.slice(0, sepIndex);
	const submittedPass = decoded.slice(sepIndex + 1);

	if (submittedUser !== user || submittedPass !== pass) {
		return unauthorized();
	}

	return NextResponse.next();
}
