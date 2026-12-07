import type { NextApiHandler } from "next";
import { getProteinAnnotations } from "../../../../../lib/data/queries/getProteinAnnotations";
import { withErrorSanitizer } from "../../../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const uniprotId =
		typeof req.query.uniprotId === "string" ? req.query.uniprotId : "";
	if (!uniprotId) {
		res.status(400).json({ error: "Missing uniprotId" });
		return;
	}

	const stats = await getProteinAnnotations(uniprotId);
	res.status(200).json({ data: stats });
};

export default withErrorSanitizer(handler);
