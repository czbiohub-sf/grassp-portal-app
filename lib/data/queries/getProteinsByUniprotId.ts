import type { ProteinDocument } from "@/types/proteins";
import { getMongoCollection } from "../../server/db";

export async function getProteinsByUniprotId(
	uniprotId: string,
): Promise<ProteinDocument[]> {
	const collection = await getMongoCollection<ProteinDocument>("proteins");
	return collection.find({ uniprot_id: uniprotId.toUpperCase() }).toArray();
}
