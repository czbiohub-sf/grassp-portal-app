import {
	detectInputType,
	type ProteinDocument,
	type ProteinSearchResponse,
	type ProteinSearchResult,
} from "@/types/proteins";
import { getMongoCollection } from "../../server/db";
import { escapeRegex } from "../escape-regex";

function formatResult(
	protein: ProteinDocument,
	matchType: ProteinSearchResult["match_type"],
	score: number,
): ProteinSearchResult {
	return {
		uniprot_id: protein.uniprot_id,
		entry_name: protein.uniprot_metadata?.entry_name ?? null,
		gene_primary: protein.uniprot_metadata?.gene_primary ?? null,
		protein_name: protein.uniprot_metadata?.protein_name ?? null,
		organism_name: protein.uniprot_metadata?.organism_name ?? null,
		dataset_id: protein.dataset_id,
		match_type: matchType,
		score,
	};
}

function detectExactMatch(
	topResult: (ProteinDocument & { score: number }) | undefined,
	upperQuery: string,
	inputType: ReturnType<typeof detectInputType>,
): ProteinSearchResponse["exact_match"] {
	if (!topResult) return null;

	if (topResult.uniprot_id === upperQuery) {
		return { type: "uniprot_id", uniprot_id: topResult.uniprot_id };
	}

	if (inputType === "entry_name") {
		const [gene, species] = upperQuery.split("_");
		const geneMatches =
			topResult.uniprot_metadata?.gene_primary?.toUpperCase() === gene;
		const speciesMatches = topResult.uniprot_metadata?.organism_name
			?.toUpperCase()
			.includes(species);

		if (geneMatches && speciesMatches) {
			return { type: "entry_name", uniprot_id: topResult.uniprot_id };
		}
	}

	return null;
}

async function fallbackRegexSearch(
	collection: Awaited<ReturnType<typeof getMongoCollection>>,
	query: string,
	limit: number,
	offset: number,
	species?: string[],
): Promise<ProteinSearchResponse> {
	const regexPattern = { $regex: escapeRegex(query), $options: "i" };

	const pipeline: Record<string, unknown>[] = [
		{
			$match: {
				$or: [
					{ uniprot_id: regexPattern },
					{ "uniprot_metadata.gene_primary": regexPattern },
					{ "uniprot_metadata.gene_names": regexPattern },
					{ "uniprot_metadata.protein_name": regexPattern },
				],
			},
		},
		{
			$group: {
				_id: "$uniprot_id",
				doc: { $first: "$$ROOT" },
			},
		},
		{ $replaceRoot: { newRoot: "$doc" } },
	];

	const speciesMatch =
		species && species.length > 0
			? [{ $match: { "uniprot_metadata.organism_name": { $in: species } } }]
			: [];

	pipeline.push({
		$facet: {
			results: [...speciesMatch, { $skip: offset }, { $limit: limit }],
			species: [
				{
					$match: {
						"uniprot_metadata.organism_name": { $nin: [null, ""] },
					},
				},
				{ $group: { _id: "$uniprot_metadata.organism_name" } },
				{ $sort: { _id: 1 } },
			],
			totalCount: [...speciesMatch, { $count: "count" }],
		},
	});

	const [facetResult] = await collection
		.aggregate(pipeline, { allowDiskUse: true })
		.toArray();

	const results = (facetResult.results ?? []) as ProteinDocument[];
	const availableSpecies = (
		(facetResult.species ?? []) as { _id: string }[]
	).map((s) => s._id);
	const totalCount =
		(facetResult.totalCount as { count: number }[])?.[0]?.count ?? 0;

	return {
		results: results.map((r) => formatResult(r, "fuzzy", 1.0)),
		exact_match: null,
		total_count: totalCount,
		available_species: availableSpecies,
	};
}

export async function searchProteins(
	query: string,
	limit: number,
	offset: number,
	species?: string[],
): Promise<ProteinSearchResponse> {
	const collection = await getMongoCollection("proteins");
	const inputType = detectInputType(query);
	const trimmedQuery = query.trim();
	const upperQuery = trimmedQuery.toUpperCase();
	const lowerQuery = trimmedQuery.toLowerCase();

	const shouldClauses: Record<string, unknown>[] = [
		{
			text: {
				query: upperQuery,
				path: "uniprot_id",
				score: { boost: { value: 10 } },
			},
		},
		{
			regex: {
				query: `${lowerQuery}.*`,
				path: "uniprot_metadata.gene_primary",
				allowAnalyzedField: true,
				score: { boost: { value: 8 } },
			},
		},
		{
			regex: {
				query: `${lowerQuery}.*`,
				path: "uniprot_id",
				allowAnalyzedField: true,
				score: { boost: { value: 7 } },
			},
		},
		{
			text: {
				query: trimmedQuery,
				path: "uniprot_metadata.gene_primary",
				score: { boost: { value: 5 } },
			},
		},
		{
			text: {
				query: trimmedQuery,
				path: "uniprot_metadata.protein_name",
				score: { constant: { value: 4 } },
			},
		},
		{
			text: {
				query: trimmedQuery,
				path: "uniprot_metadata.gene_names",
				fuzzy: { maxEdits: 1 },
				score: { boost: { value: 3 } },
			},
		},
		{
			text: {
				query: trimmedQuery,
				path: "uniprot_metadata.protein_name",
				fuzzy: { maxEdits: 2 },
				score: { constant: { value: 2 } },
			},
		},
		{
			text: {
				query: trimmedQuery,
				path: "uniprot_metadata.gene_primary",
				fuzzy: { maxEdits: 2 },
				score: { boost: { value: 2 } },
			},
		},
	];

	if (inputType === "entry_name") {
		const [gene] = upperQuery.split("_");
		shouldClauses.push({
			text: {
				query: gene,
				path: "uniprot_metadata.gene_primary",
				score: { boost: { value: 8 } },
			},
		});
	}

	try {
		const pipeline: Record<string, unknown>[] = [
			{
				$search: {
					index: "protein_search_index",
					compound: {
						should: shouldClauses,
						minimumShouldMatch: 1,
					},
				},
			},
			{
				$addFields: {
					score: { $meta: "searchScore" },
					startsWithQuery: {
						$cond: {
							if: {
								$regexMatch: {
									input: { $toLower: "$uniprot_metadata.gene_primary" },
									regex: `^${lowerQuery}`,
								},
							},
							// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
							then: 1,
							else: 0,
						},
					},
					startsWithProteinNameExact: {
						$cond: {
							if: {
								$regexMatch: {
									input: { $toLower: "$uniprot_metadata.protein_name" },
									regex: `^${lowerQuery}(,|\\s*\\(|$)`,
								},
							},
							// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
							then: 1,
							else: 0,
						},
					},
					startsWithProteinName: {
						$cond: {
							if: {
								$regexMatch: {
									input: { $toLower: "$uniprot_metadata.protein_name" },
									regex: `^${lowerQuery}([^a-z-]|$)`,
								},
							},
							// biome-ignore lint/suspicious/noThenProperty: MongoDB $cond operator
							then: 1,
							else: 0,
						},
					},
					geneNameLength: {
						$strLenCP: {
							$ifNull: ["$uniprot_metadata.gene_primary", ""],
						},
					},
					organismWeight: {
						$switch: {
							branches: [
								{
									case: {
										$regexMatch: {
											input: "$uniprot_metadata.organism_name",
											regex: "^Homo sapiens",
										},
									},
									// biome-ignore lint/suspicious/noThenProperty: MongoDB $switch operator
									then: 0,
								},
								{
									case: {
										$regexMatch: {
											input: "$uniprot_metadata.organism_name",
											regex: "^Mus musculus",
										},
									},
									// biome-ignore lint/suspicious/noThenProperty: MongoDB $switch operator
									then: 1,
								},
								{
									case: {
										$regexMatch: {
											input: "$uniprot_metadata.organism_name",
											regex: "^Saccharomyces",
										},
									},
									// biome-ignore lint/suspicious/noThenProperty: MongoDB $switch operator
									then: 2,
								},
							],
							default: 3,
						},
					},
				},
			},
			{
				$sort: {
					startsWithQuery: -1,
					startsWithProteinNameExact: -1,
					startsWithProteinName: -1,
					geneNameLength: 1,
					organismWeight: 1,
					score: -1,
				},
			},
			{ $limit: 5000 },
			{
				$group: {
					_id: "$uniprot_id",
					doc: { $first: "$$ROOT" },
				},
			},
			{ $replaceRoot: { newRoot: "$doc" } },
			{
				$sort: {
					startsWithQuery: -1,
					startsWithProteinNameExact: -1,
					startsWithProteinName: -1,
					geneNameLength: 1,
					organismWeight: 1,
					score: -1,
				},
			},
		];

		const speciesMatch =
			species && species.length > 0
				? [{ $match: { "uniprot_metadata.organism_name": { $in: species } } }]
				: [];

		pipeline.push({
			$facet: {
				results: [
					...speciesMatch,
					{ $skip: offset },
					{ $limit: limit },
					{
						$project: {
							_id: 1,
							uniprot_id: 1,
							dataset_id: 1,
							author_compartment: 1,
							universal_compartment: 1,
							"uniprot_metadata.entry_name": 1,
							"uniprot_metadata.gene_primary": 1,
							"uniprot_metadata.protein_name": 1,
							"uniprot_metadata.organism_name": 1,
							score: 1,
						},
					},
				],
				species: [
					{
						$match: {
							"uniprot_metadata.organism_name": { $nin: [null, ""] },
						},
					},
					{ $group: { _id: "$uniprot_metadata.organism_name" } },
					{ $sort: { _id: 1 } },
				],
				totalCount: [...speciesMatch, { $count: "count" }],
			},
		});

		const [facetResult] = await collection
			.aggregate(pipeline, { allowDiskUse: true })
			.toArray();

		const results = (facetResult.results ?? []) as (ProteinDocument & {
			score: number;
		})[];
		const availableSpecies = (
			(facetResult.species ?? []) as { _id: string }[]
		).map((s) => s._id);
		const totalCount =
			(facetResult.totalCount as { count: number }[])?.[0]?.count ?? 0;

		const exactMatch = detectExactMatch(results[0], upperQuery, inputType);

		return {
			results: results.map((r) =>
				formatResult(
					r,
					r.uniprot_id === upperQuery ? "exact_id" : "fuzzy",
					r.score,
				),
			),
			exact_match: exactMatch,
			total_count: totalCount,
			available_species: availableSpecies,
		};
	} catch (error) {
		console.warn(
			"Atlas Search failed, falling back to regex search:",
			error instanceof Error ? error.message : error,
		);
		return fallbackRegexSearch(
			collection,
			trimmedQuery,
			limit,
			offset,
			species,
		);
	}
}
