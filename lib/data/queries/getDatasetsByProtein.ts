import type { DatasetWithProteinInfo } from "@/types/proteins";
import {
	GRASSP_ANNOTATION_OPTIONS,
	grasspAnnotationExpression,
	grasspAnnotationProbabilityExpression,
} from "@/types/proteins";
import { getMongoCollection } from "../../server/db";

export async function getDatasetsByProtein(
	uniprotId: string,
): Promise<DatasetWithProteinInfo[]> {
	const proteinsCollection = await getMongoCollection("proteins");

	const pipeline = [
		{
			$match: {
				uniprot_id: uniprotId.toUpperCase(),
			},
		},
		{
			$group: {
				_id: "$dataset_id",
				gene_symbol: { $first: "$all_obs_columns.gene_symbol" },
				author_compartment: { $first: "$author_compartment" },
				universal_compartment: { $first: "$universal_compartment" },
				author_compartment_confidence: {
					$first: "$author_compartment_confidence",
				},
				universal_compartment_confidence: {
					$first: "$universal_compartment_confidence",
				},
				// TEMPORARY: one label (and its probability) per selectable grassp
				// annotation column.
				...Object.fromEntries(
					GRASSP_ANNOTATION_OPTIONS.flatMap((option) => [
						[
							`grassp_${option.key}`,
							{ $first: grasspAnnotationExpression(option) },
						],
						[
							`grassp_probability_${option.key}`,
							{ $first: grasspAnnotationProbabilityExpression(option) },
						],
					]),
				),
			},
		},
		{
			$lookup: {
				from: "datasets",
				localField: "_id",
				foreignField: "h5ad_name",
				as: "dataset",
			},
		},
		{
			$unwind: "$dataset",
		},
		{
			$project: {
				_id: "$dataset._id",
				h5ad_name: "$dataset.h5ad_name",
				protein_count: "$dataset.protein_count",
				sample_count: "$dataset.sample_count",
				publication_title: "$dataset.publication.publication_title",
				publication_authors: {
					$cond: {
						if: { $isArray: "$dataset.publication.publication_authors" },
						// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
						then: {
							$reduce: {
								input: "$dataset.publication.publication_authors",
								initialValue: "",
								in: {
									$cond: {
										if: { $eq: ["$$value", ""] },
										// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
										then: "$$this",
										else: { $concat: ["$$value", ", ", "$$this"] },
									},
								},
							},
						},
						else: "$dataset.publication.publication_authors",
					},
				},
				publication_date: "$dataset.publication.publication_date",
				publication_journal: "$dataset.publication.publication_journal",
				gene_symbol: "$gene_symbol",
				author_compartment: "$author_compartment",
				universal_compartment: "$universal_compartment",
				author_compartment_confidence: "$author_compartment_confidence",
				universal_compartment_confidence: "$universal_compartment_confidence",
				grassp_annotations: Object.fromEntries(
					GRASSP_ANNOTATION_OPTIONS.map((option) => [
						option.key,
						`$grassp_${option.key}`,
					]),
				),
				grassp_annotation_probabilities: Object.fromEntries(
					GRASSP_ANNOTATION_OPTIONS.map((option) => [
						option.key,
						`$grassp_probability_${option.key}`,
					]),
				),
				enrichment_strategy: {
					$reduce: {
						input: {
							$filter: {
								input: {
									$setUnion: "$dataset.samples.subcellular_enrichment_strategy",
								},
								cond: {
									$and: [{ $ne: ["$$this", null] }, { $ne: ["$$this", ""] }],
								},
							},
						},
						initialValue: "",
						in: {
							$cond: {
								if: { $eq: ["$$value", ""] },
								// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
								then: "$$this",
								else: { $concat: ["$$value", ", ", "$$this"] },
							},
						},
					},
				},
			},
		},
		{
			$sort: { publication_date: -1 },
		},
	];

	const results = await proteinsCollection
		.aggregate(pipeline, { allowDiskUse: true })
		.toArray();
	return results as DatasetWithProteinInfo[];
}
