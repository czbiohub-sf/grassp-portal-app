import type { NextApiHandler } from "next";
import { fetchDatasetById } from "../../../../lib/data/datasets";
import { withErrorSanitizer } from "../../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const datasetId =
		typeof req.query.datasetId === "string" ? req.query.datasetId : "";
	if (!datasetId) {
		res.status(400).json({ error: "Missing datasetId" });
		return;
	}

	const dataset = await fetchDatasetById(datasetId);
	if (!dataset) {
		res.status(404).json({ error: "Dataset not found" });
		return;
	}

	res.status(200).json({ data: dataset });
};

export default withErrorSanitizer(handler);
