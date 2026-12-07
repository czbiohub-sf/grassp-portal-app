import type { NextApiHandler } from "next";

/**
 * Liveness / readiness probe target. Kept out of the Basic Auth proxy
 * (see proxy.ts ALWAYS_OPEN) so kubelet's unauthenticated probes don't get
 * 401'd into a CrashLoopBackOff loop.
 */
const handler: NextApiHandler = (_req, res) => {
	res.status(200).json({ ok: true });
};

export default handler;
