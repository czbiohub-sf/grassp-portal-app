import type { IntegratedMapAnnotation } from "@/types/proteins";
import { getMongoCollection } from "../../server/db";

/**
 * Fetch the integrated-map annotation for a protein in a given organism (e.g. the
 * pan-human map). Returns null when no map covers this organism/protein.
 */
export async function getIntegratedMapAnnotation(
	uniprotId: string,
	organismId: number,
): Promise<IntegratedMapAnnotation | null> {
	const collection =
		await getMongoCollection<IntegratedMapAnnotation>("integrated_maps");
	return collection.findOne({
		organism_id: organismId,
		uniprot_id: uniprotId.toUpperCase(),
	});
}
