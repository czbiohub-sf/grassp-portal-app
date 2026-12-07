import type { NextApiHandler } from "next";
import { searchProteins } from "../../../../lib/data/queries/searchProteins";
import { withErrorSanitizer } from "../../../../lib/server/with-error-sanitizer";

const handler: NextApiHandler = async (req, res) => {
	const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
	if (!q) {
		res.status(400).json({ error: "Query parameter 'q' is required" });
		return;
	}

	const species =
		typeof req.query.species === "string"
			? req.query.species
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean)
			: Array.isArray(req.query.species)
				? req.query.species
				: undefined;
	const limit = Math.min(Math.max(0, Number(req.query.limit) || 20), 100);
	const offset = Math.max(0, Number(req.query.offset) || 0);

	const result = await searchProteins(q, limit, offset, species);

	res.status(200).json({
		data: result.results,
		meta: {
			total: result.total_count,
			limit,
			offset,
			exact_match: result.exact_match,
			available_species: result.available_species,
		},
	});
};

export default withErrorSanitizer(handler);
