import * as Sentry from "@sentry/nextjs";
import type { NextApiHandler } from "next";

/**
 * Wraps a Next.js API handler so that uncaught errors are captured by Sentry
 * and surfaced to the client as a generic 500 response — preventing leaks of
 * internal details (DB URIs, stack traces, etc.).
 *
 * In development, the raw error is rethrown so Next.js's error overlay shows it.
 */
export function withErrorSanitizer(handler: NextApiHandler): NextApiHandler {
	return async (req, res) => {
		try {
			await handler(req, res);
		} catch (error) {
			Sentry.captureException(error);

			if (process.env.NODE_ENV !== "production") {
				throw error;
			}

			if (!res.headersSent) {
				res.status(500).json({ error: "Something went wrong" });
			}
		}
	};
}
