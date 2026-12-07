import { getMongoCollection } from "../../server/db";

export async function getDatasetCountByOrganism(
	organismId: number,
): Promise<number> {
	const collection = await getMongoCollection("datasets");
	return collection.countDocuments({
		"samples.organism_ontology_term_id": `NCBITaxon:${organismId}`,
	});
}
