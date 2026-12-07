import type { NextApiHandler } from "next";
import { getDatasetsByProtein } from "../../../../../lib/data/queries/getDatasetsByProtein";
import { getProteinsByUniprotId } from "../../../../../lib/data/queries/getProteinsByUniprotId";
import { withErrorSanitizer } from "../../../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const uniprotId =
		typeof req.query.uniprotId === "string" ? req.query.uniprotId : "";
	if (!uniprotId) {
		res.status(400).json({ error: "Missing uniprotId" });
		return;
	}

	const [proteins, datasets] = await Promise.all([
		getProteinsByUniprotId(uniprotId),
		getDatasetsByProtein(uniprotId),
	]);

	const protein = proteins[0];
	if (!protein) {
		res.status(404).json({ error: "Protein not found" });
		return;
	}

	res.status(200).json({
		data: {
			uniprot_id: protein.uniprot_id,
			uniprot_metadata: protein.uniprot_metadata,
			datasets,
		},
	});
};

export default withErrorSanitizer(handler);
