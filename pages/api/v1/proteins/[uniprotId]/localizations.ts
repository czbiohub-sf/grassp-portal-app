import type { NextApiHandler } from "next";
import { getProteinLocalizations } from "../../../../../lib/data/queries/getProteinLocalizations";
import { withErrorSanitizer } from "../../../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const uniprotId =
		typeof req.query.uniprotId === "string" ? req.query.uniprotId : "";
	if (!uniprotId) {
		res.status(400).json({ error: "Missing uniprotId" });
		return;
	}

	const result = await getProteinLocalizations(uniprotId);
	if (!result) {
		res.status(404).json({ error: "Protein not found" });
		return;
	}

	res.status(200).json({ data: result });
};

export default withErrorSanitizer(handler);
