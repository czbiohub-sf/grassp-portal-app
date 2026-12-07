import type { NextApiHandler } from "next";
import { withErrorSanitizer } from "../../lib/server/with-error-sanitizer";

export const config = {
	api: {
		bodyParser: false,
	},
};

async function readRawBody(
	req: Parameters<NextApiHandler>[0],
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
		req.on("end", () => resolve(Buffer.concat(chunks)));
		req.on("error", reject);
	});
}

const handler: NextApiHandler = async (req, res) => {
	if (req.method !== "POST") {
		res.status(405).end();
		return;
	}
	const configuredDsn =
		process.env.NEXT_PUBLIC_SENTRY_DSN ?? process.env.SENTRY_DSN;
	if (!configuredDsn) {
		res.status(500).json({ error: "Sentry not configured" });
		return;
	}

	const allowed = new URL(configuredDsn);
	const allowedHost = allowed.hostname;
	const allowedProjectId = allowed.pathname.replace("/", "");

	const body = await readRawBody(req);
	if (body.length === 0) {
		res.status(400).json({ error: "Empty body" });
		return;
	}

	const text = body.toString("utf8");
	let header: { dsn?: string };
	try {
		header = JSON.parse(text.split("\n")[0]);
	} catch {
		res.status(400).json({ error: "Bad envelope" });
		return;
	}
	if (!header.dsn) {
		res.status(400).json({ error: "Missing dsn" });
		return;
	}
	const dsn = new URL(header.dsn);
	const projectId = dsn.pathname.replace("/", "");

	if (dsn.hostname !== allowedHost || projectId !== allowedProjectId) {
		res.status(400).json({ error: "Invalid envelope target" });
		return;
	}

	await fetch(`https://${allowedHost}/api/${projectId}/envelope/`, {
		method: "POST",
		body: new Uint8Array(body),
		headers: { "Content-Type": "application/x-sentry-envelope" },
	});

	res.status(200).json({});
};

export default withErrorSanitizer(handler);
