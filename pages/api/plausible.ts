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
	const allowedDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
	if (!allowedDomain) {
		res.status(404).json({ error: "Not configured" });
		return;
	}

	const origin = req.headers.origin;
	if (origin) {
		try {
			const hostname = new URL(origin).hostname;
			if (hostname !== allowedDomain) {
				res.status(403).json({ error: "Forbidden" });
				return;
			}
		} catch {
			res.status(400).json({ error: "Bad request" });
			return;
		}
	}

	const rawBody = await readRawBody(req);
	if (rawBody.length === 0) {
		res.status(400).json({ error: "Empty body" });
		return;
	}

	const response = await fetch("https://plausible.io/api/event", {
		method: "POST",
		body: new Uint8Array(rawBody),
		headers: {
			"Content-Type": "application/json",
			"User-Agent": (req.headers["user-agent"] as string) ?? "",
			"X-Forwarded-For": (req.headers["x-forwarded-for"] as string) ?? "",
		},
	});

	if (!response.ok) {
		res.status(response.status).end();
		return;
	}
	res.status(200).json({});
};

export default withErrorSanitizer(handler);
