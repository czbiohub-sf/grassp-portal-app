import type {
	DatasetDetailsItem,
	DatasetListItem,
	DatasetsSearch,
	FilterOptions,
} from "@/types/datasets";
import { getMongoCollection } from "../server/db";
import { escapeRegex } from "./escape-regex";
import {
	FIXTURE_DATASETS_LIST,
	FIXTURE_FILTER_OPTIONS,
	fixtureDatasetById,
	USE_FIXTURES,
} from "./fixtures";

// Distinct, non-empty values for a `samples.*` field, as an array. Same
// flatten pattern as the `organism` projection below, minus the reduce-to-string.
function distinctSampleValues(field: string) {
	return {
		$filter: {
			input: { $setUnion: `$samples.${field}` },
			cond: { $and: [{ $ne: ["$$this", null] }, { $ne: ["$$this", ""] }] },
		},
	};
}

// Distinct {name, id} cell-line pairs, keeping each name's Cellosaurus
// accession (cell_line_ontology_term_id) so the UI can link straight to it.
// $setUnion dedupes identical objects.
function distinctCellLines() {
	return {
		$setUnion: {
			$map: {
				input: {
					$filter: {
						input: "$samples",
						as: "s",
						cond: {
							$and: [
								{ $ne: ["$$s.cell_line", null] },
								{ $ne: ["$$s.cell_line", ""] },
							],
						},
					},
				},
				as: "s",
				in: { name: "$$s.cell_line", id: "$$s.cell_line_ontology_term_id" },
			},
		},
	};
}

export async function fetchDatasets(
	search: DatasetsSearch,
): Promise<{ datasets: DatasetListItem[]; totalCount: number }> {
	if (USE_FIXTURES) {
		return {
			datasets: FIXTURE_DATASETS_LIST,
			totalCount: FIXTURE_DATASETS_LIST.length,
		};
	}
	const collection = await getMongoCollection();

	const matchStage: Record<string, unknown> = {};

	if (
		search.minProteinCount !== undefined ||
		search.maxProteinCount !== undefined
	) {
		const range: Record<string, number> = {};
		if (search.minProteinCount !== undefined)
			range.$gte = search.minProteinCount;
		if (search.maxProteinCount !== undefined)
			range.$lte = search.maxProteinCount;
		matchStage.protein_count = range;
	}

	if (
		search.minSampleCount !== undefined ||
		search.maxSampleCount !== undefined
	) {
		const range: Record<string, number> = {};
		if (search.minSampleCount !== undefined) range.$gte = search.minSampleCount;
		if (search.maxSampleCount !== undefined) range.$lte = search.maxSampleCount;
		matchStage.sample_count = range;
	}

	if (search.publicationYear && search.publicationYear.length > 0) {
		const years = search.publicationYear.map((y) => Number.parseInt(y, 10));
		matchStage["publication.publication_date"] = {
			$gte: new Date(`${Math.min(...years)}-01-01`),
			$lte: new Date(`${Math.max(...years)}-12-31`),
		};
	}

	if (search.tissueType && search.tissueType.length > 0) {
		matchStage["samples.tissue_type"] = { $in: search.tissueType };
	}
	if (search.tissue && search.tissue.length > 0) {
		matchStage["samples.tissue"] = { $in: search.tissue };
	}
	if (search.cellLine && search.cellLine.length > 0) {
		matchStage["samples.cell_line"] = { $in: search.cellLine };
	}
	if (search.enrichmentStrategy && search.enrichmentStrategy.length > 0) {
		matchStage["samples.subcellular_enrichment_strategy"] = {
			$in: search.enrichmentStrategy,
		};
	}
	if (search.disease && search.disease.length > 0) {
		matchStage["samples.disease"] = { $in: search.disease };
	}
	if (search.organism && search.organism.length > 0) {
		matchStage["samples.organism"] = { $in: search.organism };
	}

	const pipeline: Record<string, unknown>[] = [];

	if (search.q && search.q.trim().length > 0) {
		const q = search.q.trim();
		pipeline.push({
			$search: {
				index: "dataset_search_index",
				compound: {
					should: [
						{
							autocomplete: {
								query: q,
								path: "publication.publication_title",
								score: { boost: { value: 5 } },
							},
						},
						{
							autocomplete: {
								query: q,
								path: "publication.publication_authors",
								score: { boost: { value: 5 } },
							},
						},
						{
							autocomplete: {
								query: q,
								path: "samples.organism",
								score: { boost: { value: 3 } },
							},
						},
						{
							autocomplete: {
								query: q,
								path: "samples.subcellular_enrichment_strategy",
								score: { boost: { value: 3 } },
							},
						},
						{
							text: {
								query: q,
								path: "publication.publication_title",
								score: { boost: { value: 10 } },
							},
						},
						{
							text: {
								query: q,
								path: "publication.publication_authors",
								score: { boost: { value: 10 } },
							},
						},
						{
							text: {
								query: q,
								path: "samples.organism",
								score: { boost: { value: 5 } },
							},
						},
						{
							text: {
								query: q,
								path: "samples.subcellular_enrichment_strategy",
								score: { boost: { value: 5 } },
							},
						},
						{
							text: {
								query: q,
								path: "publication.publication_title",
								fuzzy: { maxEdits: 1 },
							},
						},
						{
							text: {
								query: q,
								path: "publication.publication_authors",
								fuzzy: { maxEdits: 1 },
							},
						},
						{ text: { query: q, path: "_id" } },
					],
					minimumShouldMatch: 1,
				},
			},
		});
	}

	pipeline.push(
		{ $match: matchStage },
		{
			$project: {
				_id: 1,
				protein_count: 1,
				sample_count: 1,
				publication_title: "$publication.publication_title",
				publication_authors: {
					$reduce: {
						input: "$publication.publication_authors",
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
				publication_date: "$publication.publication_date",
				publication_journal: "$publication.publication_journal",
				publication_doi: "$publication.publication_doi",
				tissue: distinctSampleValues("tissue"),
				tissue_general: distinctSampleValues("tissue_general"),
				cell_line: distinctCellLines(),
				cell_type: distinctSampleValues("cell_type"),
				sex: distinctSampleValues("sex"),
				development_stage: distinctSampleValues("development_stage"),
				system: distinctSampleValues("system"),
				mass_spec_method: distinctSampleValues("mass_spec_method"),
				disease: distinctSampleValues("disease"),
				experimental_perturbation: distinctSampleValues(
					"experimental_perturbation",
				),
				organism: {
					$reduce: {
						input: {
							$filter: {
								input: { $setUnion: "$samples.organism" },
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
				enrichment_strategy: {
					$reduce: {
						input: {
							$filter: {
								input: {
									$setUnion: "$samples.subcellular_enrichment_strategy",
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
	);

	if (search.sortBy) {
		pipeline.push({
			$sort: {
				[search.sortBy]: search.sortDir === "desc" ? -1 : 1,
			},
		});
	}

	try {
		const [datasets, totalCount] = await Promise.all([
			collection
				.aggregate(pipeline, { allowDiskUse: true })
				.toArray() as Promise<DatasetListItem[]>,
			collection.countDocuments(),
		]);
		return { datasets, totalCount };
	} catch (error) {
		if (!search.q || search.q.trim().length === 0) throw error;
		// Atlas Search (`$search`) is unavailable (in-cluster Mongo in rdev/staging
		// doesn't ship it). Retry with a $regex fallback on the same fields.
		console.warn(
			"Atlas Search failed for datasets, falling back to regex:",
			error instanceof Error ? error.message : error,
		);
		return fetchDatasetsRegex(search, matchStage);
	}
}

async function fetchDatasetsRegex(
	search: DatasetsSearch,
	baseMatch: Record<string, unknown>,
): Promise<{ datasets: DatasetListItem[]; totalCount: number }> {
	const collection = await getMongoCollection();
	const q = search.q?.trim();
	const matchStage: Record<string, unknown> = { ...baseMatch };
	if (q && q.length > 0) {
		const regex = { $regex: escapeRegex(q), $options: "i" };
		matchStage.$or = [
			{ _id: regex },
			{ "publication.publication_title": regex },
			{ "publication.publication_authors": regex },
			{ "samples.organism": regex },
			{ "samples.subcellular_enrichment_strategy": regex },
		];
	}

	const pipeline: Record<string, unknown>[] = [
		{ $match: matchStage },
		{
			$project: {
				_id: 1,
				protein_count: 1,
				sample_count: 1,
				publication_title: "$publication.publication_title",
				publication_authors: {
					$reduce: {
						input: "$publication.publication_authors",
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
				publication_date: "$publication.publication_date",
				publication_journal: "$publication.publication_journal",
				publication_doi: "$publication.publication_doi",
				tissue: distinctSampleValues("tissue"),
				tissue_general: distinctSampleValues("tissue_general"),
				cell_line: distinctCellLines(),
				cell_type: distinctSampleValues("cell_type"),
				sex: distinctSampleValues("sex"),
				development_stage: distinctSampleValues("development_stage"),
				system: distinctSampleValues("system"),
				mass_spec_method: distinctSampleValues("mass_spec_method"),
				disease: distinctSampleValues("disease"),
				experimental_perturbation: distinctSampleValues(
					"experimental_perturbation",
				),
				organism: {
					$reduce: {
						input: {
							$filter: {
								input: { $setUnion: "$samples.organism" },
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
				enrichment_strategy: {
					$reduce: {
						input: {
							$filter: {
								input: {
									$setUnion: "$samples.subcellular_enrichment_strategy",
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
	];

	if (search.sortBy) {
		pipeline.push({
			$sort: {
				[search.sortBy]: search.sortDir === "desc" ? -1 : 1,
			},
		});
	}

	const [datasets, totalCount] = await Promise.all([
		collection.aggregate(pipeline, { allowDiskUse: true }).toArray() as Promise<
			DatasetListItem[]
		>,
		collection.countDocuments(),
	]);
	return { datasets, totalCount };
}

export async function fetchFilterOptions(): Promise<FilterOptions> {
	if (USE_FIXTURES) return FIXTURE_FILTER_OPTIONS;
	const collection = await getMongoCollection();

	const filterData = await collection
		.aggregate(
			[
				{
					$facet: {
						publicationYears: [
							{
								$match: {
									"publication.publication_date": { $ne: null },
								},
							},
							{
								$project: {
									year: { $year: "$publication.publication_date" },
								},
							},
							{ $group: { _id: "$year" } },
							{ $sort: { _id: -1 } },
						],
						tissueTypes: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.tissue_type": { $nin: [null, ""] },
								},
							},
							{ $group: { _id: "$samples.tissue_type" } },
							{ $sort: { _id: 1 } },
						],
						tissues: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.tissue": { $nin: [null, ""] },
								},
							},
							{ $group: { _id: "$samples.tissue" } },
							{ $sort: { _id: 1 } },
						],
						cellLines: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.cell_line": { $nin: [null, ""] },
								},
							},
							{ $group: { _id: "$samples.cell_line" } },
							{ $sort: { _id: 1 } },
						],
						enrichmentStrategies: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.subcellular_enrichment_strategy": {
										$nin: [null, ""],
									},
								},
							},
							{
								$group: {
									_id: "$samples.subcellular_enrichment_strategy",
								},
							},
							{ $sort: { _id: 1 } },
						],
						diseases: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.disease": { $nin: [null, ""] },
								},
							},
							{ $group: { _id: "$samples.disease" } },
							{ $sort: { _id: 1 } },
						],
						organisms: [
							{ $unwind: "$samples" },
							{
								$match: {
									"samples.organism": { $nin: [null, ""] },
								},
							},
							{ $group: { _id: "$samples.organism" } },
							{ $sort: { _id: 1 } },
						],
						proteinCountRange: [
							{ $match: { protein_count: { $ne: null } } },
							{
								$group: {
									_id: null,
									min: { $min: "$protein_count" },
									max: { $max: "$protein_count" },
								},
							},
						],
						sampleCountRange: [
							{ $match: { sample_count: { $ne: null } } },
							{
								$group: {
									_id: null,
									min: { $min: "$sample_count" },
									max: { $max: "$sample_count" },
								},
							},
						],
					},
				},
			],
			{ allowDiskUse: true },
		)
		.toArray();

	// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
	const result = filterData[0] as any;

	const proteinCountRange = result.proteinCountRange[0] || {
		min: 0,
		max: 1000,
	};
	const sampleCountRange = result.sampleCountRange[0] || {
		min: 0,
		max: 100,
	};

	return {
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		publicationYears: result.publicationYears.map((item: any) => ({
			name: item._id.toString(),
		})),
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		tissueTypes: result.tissueTypes.map((item: any) => ({
			name: item._id,
		})),
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		tissues: result.tissues.map((item: any) => ({
			name: item._id,
		})),
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		cellLines: result.cellLines.map((item: any) => ({
			name: item._id,
		})),
		enrichmentStrategies: result.enrichmentStrategies.map(
			// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
			(item: any) => ({
				name: item._id,
			}),
		),
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		diseases: result.diseases.map((item: any) => ({
			name: item._id,
		})),
		// biome-ignore lint/suspicious/noExplicitAny: MongoDB aggregation result
		organisms: result.organisms.map((item: any) => ({
			name: item._id,
		})),
		proteinCountLimits: {
			min: proteinCountRange.min || 0,
			max: proteinCountRange.max || 1000,
		},
		sampleCountLimits: {
			min: sampleCountRange.min || 0,
			max: sampleCountRange.max || 100,
		},
	};
}

export async function fetchDatasetById(
	id: string,
): Promise<DatasetDetailsItem | null> {
	if (USE_FIXTURES) return fixtureDatasetById(id);
	const collection = await getMongoCollection();

	// _id is the h5ad_name (string) in this collection
	// biome-ignore lint/suspicious/noExplicitAny: _id stored as string, not ObjectId
	const dataset = await collection.findOne({ _id: id as any });

	if (!dataset) return null;

	const uniqueValues: Record<string, string[]> = {};
	const sampleFields = [
		"cell_type",
		"tissue",
		"disease",
		"subcellular_enrichment_strategy",
		"organism",
		"tissue_type",
		"sex",
		"development_stage",
	] as const;

	const samples = (dataset.samples as Array<Record<string, string>>) || [];
	for (const field of sampleFields) {
		const values = new Set<string>();
		for (const sample of samples) {
			const value = sample[field];
			if (value) values.add(value);
		}
		if (values.size > 0) {
			uniqueValues[field] = Array.from(values);
		}
	}

	// Flat metadata fields matching the `fetchDatasets` list projection, so the
	// detail page can render the same fields as the inline expanded row panel.
	const distinct = (field: string): string[] => {
		const values = new Set<string>();
		for (const sample of samples) {
			const value = sample[field];
			if (value) values.add(value);
		}
		return Array.from(values);
	};
	const arrayOrUndefined = (values: string[]) =>
		values.length > 0 ? values : undefined;
	const joinedOrUndefined = (values: string[]) =>
		values.length > 0 ? values.join(", ") : undefined;

	// Distinct {name, id} cell-line pairs, keeping each Cellosaurus accession.
	const cellLineMap = new Map<string, string | undefined>();
	for (const sample of samples) {
		const name = sample.cell_line;
		if (name && !cellLineMap.has(name)) {
			cellLineMap.set(name, sample.cell_line_ontology_term_id || undefined);
		}
	}
	const cellLines = Array.from(cellLineMap, ([name, ontologyId]) => ({
		name,
		id: ontologyId,
	}));

	const publication = dataset.publication as
		| {
				publication_title?: string;
				publication_authors?: string[];
				publication_date?: Date;
				publication_journal?: string;
				publication_doi?: string;
		  }
		| undefined;

	return {
		_id: String(dataset._id),
		protein_count: (dataset.protein_count as number) ?? 0,
		sample_count: (dataset.sample_count as number) ?? 0,
		publication_title: publication?.publication_title,
		publication_authors: publication?.publication_authors?.join(", "),
		publication_date: publication?.publication_date?.toISOString(),
		publication_journal: publication?.publication_journal,
		publication_doi: publication?.publication_doi,
		organism: joinedOrUndefined(distinct("organism")),
		enrichment_strategy: joinedOrUndefined(
			distinct("subcellular_enrichment_strategy"),
		),
		tissue: arrayOrUndefined(distinct("tissue")),
		tissue_general: arrayOrUndefined(distinct("tissue_general")),
		cell_line: cellLines.length > 0 ? cellLines : undefined,
		cell_type: arrayOrUndefined(distinct("cell_type")),
		sex: arrayOrUndefined(distinct("sex")),
		development_stage: arrayOrUndefined(distinct("development_stage")),
		system: arrayOrUndefined(distinct("system")),
		mass_spec_method: arrayOrUndefined(distinct("mass_spec_method")),
		disease: arrayOrUndefined(distinct("disease")),
		experimental_perturbation: arrayOrUndefined(
			distinct("experimental_perturbation"),
		),
		uniqueValues,
	};
}
