import type { NextApiHandler } from "next";
import { searchProteinsSuggestions } from "../../../lib/data/proteins";
import { withErrorSanitizer } from "../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const query = typeof req.query.query === "string" ? req.query.query : "";
	const limit =
		typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
	const data = await searchProteinsSuggestions(query, limit);
	res.status(200).json(data);
};

export default withErrorSanitizer(handler);
