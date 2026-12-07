import { getMongoCollection } from "../server/db";
import { FIXTURE_PORTAL_STATS, USE_FIXTURES } from "./fixtures";

export interface PortalStats {
	datasets: number;
	massSpecRuns: number;
	species: number;
	proteins: number;
}

export async function fetchPortalStats(): Promise<PortalStats> {
	if (USE_FIXTURES) return FIXTURE_PORTAL_STATS;
	const datasetsCollection = await getMongoCollection("datasets");
	const proteinsCollection = await getMongoCollection("proteins");

	const [datasetStats, proteinStats] = await Promise.all([
		datasetsCollection
			.aggregate<{
				datasetCount: [{ count: number }?];
				totalSamples: [{ total: number }?];
				speciesCount: [{ count: number }?];
			}>(
				[
					{
						$facet: {
							datasetCount: [{ $count: "count" }],
							totalSamples: [
								{
									$group: {
										_id: null,
										total: { $sum: "$sample_count" },
									},
								},
							],
							speciesCount: [
								{ $unwind: "$samples" },
								{
									$match: {
										"samples.organism": { $nin: [null, ""] },
									},
								},
								{ $group: { _id: "$samples.organism" } },
								{ $count: "count" },
							],
						},
					},
				],
				{ allowDiskUse: true },
			)
			.toArray(),
		proteinsCollection
			.aggregate<{ count: number }>(
				[{ $group: { _id: "$uniprot_id" } }, { $count: "count" }],
				{ allowDiskUse: true },
			)
			.toArray(),
	]);

	const result = datasetStats[0];

	return {
		datasets: result?.datasetCount[0]?.count ?? 0,
		massSpecRuns: result?.totalSamples[0]?.total ?? 0,
		species: result?.speciesCount[0]?.count ?? 0,
		proteins: proteinStats[0]?.count ?? 0,
	};
}
