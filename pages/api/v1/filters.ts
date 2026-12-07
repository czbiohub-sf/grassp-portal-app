import type { NextApiHandler } from "next";
import { fetchFilterOptions } from "../../../lib/data/datasets";
import { withErrorSanitizer } from "../../../lib/server/with-error-sanitizer";

let cached: Awaited<ReturnType<typeof fetchFilterOptions>> | null = null;
let cachedAt = 0;
const CACHE_TTL = 300_000;

const handler: NextApiHandler = async (_req, res) => {
	if (cached && Date.now() - cachedAt < CACHE_TTL) {
		res.status(200).json({ data: cached });
		return;
	}
	cached = await fetchFilterOptions();
	cachedAt = Date.now();
	res.status(200).json({ data: cached });
};

export default withErrorSanitizer(handler);
