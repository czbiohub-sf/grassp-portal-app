import type {
	AnnotationCount,
	AnnotationStats,
	GrasspAnnotationKey,
} from "@/types/proteins";
import {
	DEFAULT_GRASSP_ANNOTATION,
	GRASSP_ANNOTATION_OPTIONS,
	grasspAnnotationExpression,
} from "@/types/proteins";
import { getMongoCollection } from "../../server/db";

// Group + count one annotation field across every record of a protein.
function annotationFacet(field: string) {
	return [
		{
			$match: {
				[field]: { $exists: true, $nin: [null, ""] },
			},
		},
		{
			$group: {
				_id: `$${field}`,
				count: { $sum: 1 },
				datasetIds: { $addToSet: "$dataset_id" },
			},
		},
		{
			$project: {
				_id: 0,
				compartment: "$_id",
				count: 1,
				datasetCount: { $size: "$datasetIds" },
			},
		},
		{
			$sort: { count: -1 },
		},
	];
}

export async function getProteinAnnotations(
	uniprotId: string,
): Promise<AnnotationStats> {
	const proteinsCollection = await getMongoCollection("proteins");

	const pipeline = [
		{
			$match: {
				uniprot_id: uniprotId.toUpperCase(),
			},
		},
		{
			// Resolve each option's label once per record (column, or its legacy
			// column on older objects) so the facets below can group by it.
			$set: {
				grassp_labels: Object.fromEntries(
					GRASSP_ANNOTATION_OPTIONS.map((option) => [
						option.key,
						grasspAnnotationExpression(option),
					]),
				),
			},
		},
		{
			$facet: {
				// TEMPORARY: one facet per selectable grassp annotation column.
				...Object.fromEntries(
					GRASSP_ANNOTATION_OPTIONS.map((option) => [
						option.key,
						annotationFacet(`grassp_labels.${option.key}`),
					]),
				),
				author: annotationFacet("author_compartment"),
				total: [
					{
						$count: "count",
					},
				],
			},
		},
	];

	const results = await proteinsCollection
		.aggregate(pipeline, { allowDiskUse: true })
		.toArray();
	const result = results[0] as Record<
		GrasspAnnotationKey,
		AnnotationCount[]
	> & {
		author: AnnotationCount[];
		total: { count: number }[];
	};

	const harmonizedByColumn = Object.fromEntries(
		GRASSP_ANNOTATION_OPTIONS.map((option) => [
			option.key,
			result[option.key] ?? [],
		]),
	) as Record<GrasspAnnotationKey, AnnotationCount[]>;

	return {
		harmonized: harmonizedByColumn[DEFAULT_GRASSP_ANNOTATION],
		author: result.author,
		harmonizedByColumn,
		totalRecords: result.total[0]?.count ?? 0,
	};
}
