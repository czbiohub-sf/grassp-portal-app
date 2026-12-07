import type { IntegratedMapStats } from "@/types/maps";
import { getMongoCollection } from "../../server/db";

/**
 * Map-level roll-up for an integrated map (e.g. the pan-human consensus map):
 * how many proteins it covers and, per annotation vocabulary, how many distinct
 * terms it resolves to. Returns null when the map hasn't been imported.
 */
export async function getIntegratedMapStats(
	mapId: string,
): Promise<IntegratedMapStats | null> {
	const collection = await getMongoCollection("integrated_maps");
	const imports = await getMongoCollection<{
		_id: string;
		protein_total?: number;
	}>("integrated_map_imports");

	const pipeline = [
		{ $match: { map_id: mapId } },
		{
			$facet: {
				proteins: [{ $count: "count" }],
				vocabularies: [
					// The importer writes each protein's annotations in map-config
					// order, so the array index is the config position.
					{ $unwind: { path: "$annotations", includeArrayIndex: "position" } },
					{ $match: { "annotations.annotation": { $nin: [null, ""] } } },
					{
						$group: {
							_id: { key: "$annotations.key", label: "$annotations.label" },
							compartments: { $addToSet: "$annotations.annotation" },
							proteinCount: { $sum: 1 },
							position: { $min: "$position" },
						},
					},
					{ $sort: { position: 1 } },
					{
						$project: {
							_id: 0,
							key: "$_id.key",
							label: "$_id.label",
							compartmentCount: { $size: "$compartments" },
							proteinCount: 1,
						},
					},
				],
				meta: [
					{ $limit: 1 },
					{
						$project: {
							_id: 0,
							organism_adjective: 1,
							organism_name: 1,
							grasspviz_dataset: 1,
							color_by: 1,
						},
					},
				],
			},
		},
	];

	const [[result], importMarker] = (await Promise.all([
		collection.aggregate(pipeline, { allowDiskUse: true }).toArray(),
		imports.findOne({ _id: mapId }, { projection: { protein_total: 1 } }),
	])) as [
		{
			proteins: { count: number }[];
			vocabularies: IntegratedMapStats["vocabularies"];
			meta: {
				organism_adjective?: string;
				organism_name?: string;
				grasspviz_dataset?: string;
				color_by?: string;
			}[];
		}[],
		{ protein_total?: number } | null,
	];

	const meta = result?.meta?.[0];
	if (!meta) return null;

	return {
		mapId,
		organismAdjective: meta.organism_adjective ?? "",
		organismName: meta.organism_name ?? "",
		grasspvizDataset: meta.grasspviz_dataset ?? "",
		defaultColorBy: meta.color_by ?? "",
		proteinCount: result.proteins[0]?.count ?? 0,
		mapProteinCount: importMarker?.protein_total ?? null,
		vocabularies: result.vocabularies ?? [],
	};
}
