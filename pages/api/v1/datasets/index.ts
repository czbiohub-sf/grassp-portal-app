import type { NextApiHandler } from "next";
import { fetchDatasets } from "../../../../lib/data/datasets";
import { parseSearchParams } from "../../../../lib/search-params";
import { withErrorSanitizer } from "../../../../lib/server/with-error-sanitizer";
import { datasetsSearchSchema } from "../../../../src/types/datasets";

function toInt(value: unknown): number | undefined {
	if (value === undefined || value === null || value === "") return undefined;
	const n = Number(value);
	return Number.isNaN(n) ? undefined : n;
}

const ALLOWED_SORT_FIELDS = new Set([
	"protein_count",
	"sample_count",
	"publication_date",
	"publication_title",
	"_id",
]);

const handler: NextApiHandler = async (req, res) => {
	// Reuse the same Zod schema as the UI to coerce search params consistently
	const search = parseSearchParams(datasetsSearchSchema, req.query);
	const limit = Math.min(toInt(req.query.limit) ?? 20, 100);
	const offset = Math.max(toInt(req.query.offset) ?? 0, 0);

	if (search.sortBy && !ALLOWED_SORT_FIELDS.has(search.sortBy)) {
		res.status(400).json({ error: `Invalid sortBy field: ${search.sortBy}` });
		return;
	}

	const result = await fetchDatasets(search);
	const data = result.datasets.slice(offset, offset + limit);

	res.status(200).json({
		data,
		meta: { total: result.totalCount, limit, offset },
	});
};

export default withErrorSanitizer(handler);
